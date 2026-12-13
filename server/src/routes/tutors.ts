import type { TutorProfile } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import {
  computeOccupiedHoursOnDate,
  computeRequestExpiresAt,
  expireOverdueRequests,
  getDayRangeUtc,
  getDayScheduleHours,
  hasIntervalOverlap,
  localDateTimeToUtc,
  parseBlockedSlots,
  parseWeeklySchedule,
  type WeekdayKey,
} from '../lib/schedule.js';
import { parseSubjects, serializeSubjects } from '../lib/subjects.js';
import { DEFAULT_SCORING_WEIGHTS, scoreDaySlots, type ScoringWeights } from '../math/slotScoring.js';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth.js';

function parseScoringWeights(raw: string): Partial<ScoringWeights> {
  try {
    return JSON.parse(raw) as Partial<ScoringWeights>;
  } catch {
    return DEFAULT_SCORING_WEIGHTS;
  }
}

function buildTutorSettingsPayload(tutor: TutorProfile) {
  return {
    id: tutor.id,
    bio: tutor.bio,
    experienceYears: tutor.experienceYears,
    subjects: parseSubjects(tutor.subjects),
    hourlyRate: tutor.hourlyRate,
    maxDailyLessons: tutor.maxDailyLessons,
    allowOffScheduleRequests: tutor.allowOffScheduleRequests,
    requestLeadHours: tutor.requestLeadHours,
    paymentPhone: tutor.paymentPhone,
    paymentBank: tutor.paymentBank,
    weeklySchedule: parseWeeklySchedule(tutor.weeklyScheduleJson, tutor.workStartHour, tutor.workEndHour),
    blockedSlots: parseBlockedSlots(tutor.blockedSlotsJson),
  };
}

export const tutorsRouter = Router();

tutorsRouter.get('/', async (req, res) => {
  const subject = typeof req.query.subject === 'string' ? req.query.subject.trim() : '';
  const maxRate = req.query.maxRate ? Number(req.query.maxRate) : undefined;
  const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  const tutors = await prisma.tutorProfile.findMany({
    include: { user: { select: { fullName: true } } },
    orderBy: { experienceYears: 'desc' },
  });

  const filtered = tutors
    .map((t) => ({ ...t, parsedSubjects: parseSubjects(t.subjects) }))
    .filter((t) => {
      if (subject && !t.parsedSubjects.some((s) => s.toLowerCase().includes(subject.toLowerCase()))) {
        return false;
      }
      if (maxRate && !Number.isNaN(maxRate) && t.hourlyRate > maxRate) {
        return false;
      }
      if (search) {
        const matchName = t.user.fullName.toLowerCase().includes(search);
        const matchSub = t.parsedSubjects.some((s) => s.toLowerCase().includes(search));
        if (!matchName && !matchSub) return false;
      }
      return true;
    })
    .map((t) => ({
      id: t.id,
      fullName: t.user.fullName,
      bio: t.bio,
      experienceYears: t.experienceYears,
      subjects: t.parsedSubjects,
      hourlyRate: t.hourlyRate,
      workStartHour: t.workStartHour,
      workEndHour: t.workEndHour,
      allowOffScheduleRequests: t.allowOffScheduleRequests,
      paymentBank: t.paymentBank,
    }));

  res.json(filtered);
});

tutorsRouter.get('/me/settings', requireAuth, requireRole('TUTOR'), async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  const tutor = tutorId ? await prisma.tutorProfile.findUnique({ where: { id: tutorId } }) : null;
  if (!tutor) {
    res.status(404).json({ error: 'Профиль репетитора не найден' });
    return;
  }
  res.json(buildTutorSettingsPayload(tutor));
});

// Сохраняем настройки репетитора: график, ставку, телефон СБП / карту, внеплановые заявки
tutorsRouter.patch('/me/settings', requireAuth, requireRole('TUTOR'), async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  if (!tutorId) {
    res.status(404).json({ error: 'Профиль репетитора не найден' });
    return;
  }

  const daySchema = z.object({
    enabled: z.boolean(),
    start: z.number().int().min(7).max(21),
    end: z.number().int().min(8).max(23),
  });

  const schema = z.object({
    bio: z.string().min(5).optional(),
    experienceYears: z.number().int().min(0).max(60).optional(),
    subjects: z.array(z.string().min(1)).min(1).optional(),
    hourlyRate: z.number().int().min(0).max(50000).optional(),
    maxDailyLessons: z.number().int().min(1).max(12).optional(),
    allowOffScheduleRequests: z.boolean().optional(),
    requestLeadHours: z.number().int().min(1).max(24).optional(),
    paymentPhone: z.string().min(5).max(60).optional(),
    paymentBank: z.string().min(2).max(60).optional(),
    weeklySchedule: z
      .object({
        '0': daySchema,
        '1': daySchema,
        '2': daySchema,
        '3': daySchema,
        '4': daySchema,
        '5': daySchema,
        '6': daySchema,
      })
      .optional(),
    blockedSlots: z
      .array(
        z.object({
          id: z.string(),
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          allDay: z.boolean(),
          startHour: z.number().int().min(7).max(22),
          endHour: z.number().int().min(8).max(23),
          reason: z.string().max(120).optional(),
        }),
      )
      .optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректные настройки расписания', details: parsed.error.flatten() });
    return;
  }

  const existing = await prisma.tutorProfile.findUnique({ where: { id: tutorId } });
  if (!existing) {
    res.status(404).json({ error: 'Профиль репетитора не найден' });
    return;
  }

  const nextWeekly = parsed.data.weeklySchedule;
  let workStartHour = existing.workStartHour;
  let workEndHour = existing.workEndHour;
  if (nextWeekly) {
    const enabledDays = (['0', '1', '2', '3', '4', '5', '6'] as WeekdayKey[])
      .map((k) => nextWeekly[k])
      .filter((d) => d.enabled && d.end > d.start);
    if (enabledDays.length > 0) {
      workStartHour = Math.min(...enabledDays.map((d) => d.start));
      workEndHour = Math.max(...enabledDays.map((d) => d.end));
    }
  }

  const updated = await prisma.tutorProfile.update({
    where: { id: tutorId },
    data: {
      bio: parsed.data.bio ?? existing.bio,
      experienceYears: parsed.data.experienceYears ?? existing.experienceYears,
      subjects: parsed.data.subjects ? serializeSubjects(parsed.data.subjects) : existing.subjects,
      hourlyRate: parsed.data.hourlyRate ?? existing.hourlyRate,
      maxDailyLessons: parsed.data.maxDailyLessons ?? existing.maxDailyLessons,
      allowOffScheduleRequests: parsed.data.allowOffScheduleRequests ?? existing.allowOffScheduleRequests,
      requestLeadHours: parsed.data.requestLeadHours ?? existing.requestLeadHours,
      paymentPhone: parsed.data.paymentPhone ?? existing.paymentPhone,
      paymentBank: parsed.data.paymentBank ?? existing.paymentBank,
      weeklyScheduleJson: nextWeekly ? JSON.stringify(nextWeekly) : existing.weeklyScheduleJson,
      blockedSlotsJson: parsed.data.blockedSlots
        ? JSON.stringify(parsed.data.blockedSlots)
        : existing.blockedSlotsJson,
      workStartHour,
      workEndHour,
    },
  });

  res.json(buildTutorSettingsPayload(updated));
});

tutorsRouter.get('/favorites/ids', requireAuth, requireRole('STUDENT'), async (req: AuthedRequest, res) => {
  const studentId = req.user?.studentProfileId;
  if (!studentId) {
    res.json([]);
    return;
  }
  const favs = await prisma.favoriteTutor.findMany({
    where: { studentId },
    select: { tutorId: true },
  });
  res.json(favs.map((f) => f.tutorId));
});

tutorsRouter.post('/:id/favorite', requireAuth, requireRole('STUDENT'), async (req: AuthedRequest, res) => {
  const studentId = req.user?.studentProfileId;
  const tutorId = String(req.params.id);
  if (!studentId) {
    res.status(403).json({ error: 'Профиль ученика не найден' });
    return;
  }
  const tutor = await prisma.tutorProfile.findUnique({ where: { id: tutorId }, select: { id: true } });
  if (!tutor) {
    res.status(404).json({ error: 'Репетитор не найден' });
    return;
  }
  await prisma.favoriteTutor.upsert({
    where: { studentId_tutorId: { studentId, tutorId } },
    create: { studentId, tutorId },
    update: {},
  });
  res.status(201).json({ isFavorite: true });
});

tutorsRouter.delete('/:id/favorite', requireAuth, requireRole('STUDENT'), async (req: AuthedRequest, res) => {
  const studentId = req.user?.studentProfileId;
  const tutorId = String(req.params.id);
  if (!studentId) {
    res.status(403).json({ error: 'Профиль ученика не найден' });
    return;
  }
  await prisma.favoriteTutor.deleteMany({ where: { studentId, tutorId } });
  res.json({ isFavorite: false });
});

tutorsRouter.get('/:id', async (req, res) => {
  const tutor = await prisma.tutorProfile.findUnique({
    where: { id: String(req.params.id) },
    include: {
      user: { select: { fullName: true } },
      _count: { select: { students: true, lessons: true } },
    },
  });

  if (!tutor) {
    res.status(404).json({ error: 'Репетитор не найден' });
    return;
  }

  res.json({
    ...buildTutorSettingsPayload(tutor),
    fullName: tutor.user.fullName,
    experienceYears: tutor.experienceYears,
    workStartHour: tutor.workStartHour,
    workEndHour: tutor.workEndHour,
    scoringWeights: parseScoringWeights(tutor.scoringWeightsJson),
    studentsCount: tutor._count.students,
    lessonsCount: tutor._count.lessons,
  });
});

tutorsRouter.get('/:id/slots', async (req, res) => {
  const dateStr =
    typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);

  const tutor = await prisma.tutorProfile.findUnique({ where: { id: String(req.params.id) } });
  if (!tutor) {
    res.status(404).json({ error: 'Репетитор не найден' });
    return;
  }

  await expireOverdueRequests(tutor.id);

  const { dayStart, dayEnd } = getDayRangeUtc(dateStr);
  const windowQueryStart = new Date(dayStart.getTime() - 4 * 3600 * 1000);

  const activeLessons = await prisma.lesson.findMany({
    where: {
      tutorId: tutor.id,
      status: { in: ['SCHEDULED', 'REQUESTED'] },
      startTime: { gte: windowQueryStart, lte: dayEnd },
    },
    select: { startTime: true, durationMin: true, status: true },
  });

  const scheduledLessons = activeLessons.filter((l) => l.status === 'SCHEDULED');
  const requestedLessons = activeLessons.filter((l) => l.status === 'REQUESTED');

  const bookedHours = computeOccupiedHoursOnDate(activeLessons, dateStr);
  const scheduledHours = computeOccupiedHoursOnDate(scheduledLessons, dateStr);
  const requestedHours = computeOccupiedHoursOnDate(requestedLessons, dateStr);

  const weeklySchedule = parseWeeklySchedule(tutor.weeklyScheduleJson, tutor.workStartHour, tutor.workEndHour);
  const blockedSlots = parseBlockedSlots(tutor.blockedSlotsJson);
  const dayInfo = getDayScheduleHours({ dateStr, weeklySchedule, blockedSlots });

  const storedWeights = parseScoringWeights(tutor.scoringWeightsJson);
  const queryWeights: Partial<ScoringWeights> = {
    compactness: req.query.wCompactness !== undefined ? Number(req.query.wCompactness) : storedWeights.compactness,
    peak: req.query.wPeak !== undefined ? Number(req.query.wPeak) : storedWeights.peak,
    gapPenalty: req.query.wGap !== undefined ? Number(req.query.wGap) : storedWeights.gapPenalty,
    overloadPenalty:
      req.query.wOverload !== undefined ? Number(req.query.wOverload) : storedWeights.overloadPenalty,
  };

  // Прогоняем свободные часы через алгоритм скоринга (какие часы пометить «Оптимально»)
  const slots = dayInfo.isWorkingDay
    ? scoreDaySlots({
        bookedHours,
        workStartHour: dayInfo.windowStart,
        workEndHour: dayInfo.windowEnd,
        maxDailyLessons: tutor.maxDailyLessons,
        allowedHours: dayInfo.openHours,
        weights: queryWeights,
      })
    : [];

  // Если репетитор разрешил внеплановые заявки — собираем остальные свободные часы (8:00–22:00)
  const openSet = new Set(dayInfo.openHours);
  const occupiedSet = new Set(bookedHours);
  const offScheduleHours: number[] = [];
  if (tutor.allowOffScheduleRequests) {
    for (let h = 8; h <= 22; h++) {
      if (!openSet.has(h) && !occupiedSet.has(h)) {
        offScheduleHours.push(h);
      }
    }
  }

  res.json({
    date: dateStr,
    isWorkingDay: dayInfo.isWorkingDay,
    windowStart: dayInfo.windowStart,
    windowEnd: dayInfo.windowEnd,
    allowOffScheduleRequests: tutor.allowOffScheduleRequests,
    requestLeadHours: tutor.requestLeadHours,
    bookedHours,
    scheduledHours,
    requestedHours,
    weightsUsed: { ...DEFAULT_SCORING_WEIGHTS, ...queryWeights },
    slots,
    offScheduleHours,
  });
});

// Ученик отправляет заявку на выбранный слот (в графике или вне графика)
tutorsRouter.post('/:id/book', requireAuth, requireRole('STUDENT'), async (req: AuthedRequest, res) => {
  if (!req.user?.studentProfileId) {
    res.status(403).json({ error: 'Подать заявку на урок можно только из аккаунта ученика' });
    return;
  }

  const bodySchema = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    hour: z.number().int().min(7).max(22),
    durationMin: z.number().int().min(30).max(180).default(60),
    subject: z.string().min(2),
    topicTitle: z.string().min(2).optional(),
    studentComment: z.string().max(400).optional(),
  });

  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректные данные заявки', details: parsed.error.flatten() });
    return;
  }

  const tutor = await prisma.tutorProfile.findUnique({ where: { id: String(req.params.id) } });
  if (!tutor) {
    res.status(404).json({ error: 'Репетитор не найден' });
    return;
  }

  await expireOverdueRequests(tutor.id);

  const startTime = localDateTimeToUtc(parsed.data.date, parsed.data.hour);
  if (startTime.getTime() <= Date.now() + 30 * 60 * 1000) {
    res.status(400).json({ error: 'Нельзя подать заявку на прошедшее время или позже чем за 30 минут до начала' });
    return;
  }

  const { dayStart, dayEnd } = getDayRangeUtc(parsed.data.date);
  const sameDayActive = await prisma.lesson.findMany({
    where: {
      tutorId: tutor.id,
      status: { in: ['SCHEDULED', 'REQUESTED'] },
      startTime: {
        gte: new Date(dayStart.getTime() - 4 * 3600 * 1000),
        lte: new Date(dayEnd.getTime() + 4 * 3600 * 1000),
      },
    },
    select: { startTime: true, durationMin: true },
  });

  if (hasIntervalOverlap(sameDayActive, startTime, parsed.data.durationMin)) {
    res.status(409).json({ error: 'Выбранный интервал уже занят или по нему уже есть активная заявка' });
    return;
  }

  const weeklySchedule = parseWeeklySchedule(tutor.weeklyScheduleJson, tutor.workStartHour, tutor.workEndHour);
  const blockedSlots = parseBlockedSlots(tutor.blockedSlotsJson);
  const dayInfo = getDayScheduleHours({ dateStr: parsed.data.date, weeklySchedule, blockedSlots });

  const neededHours = Math.ceil(parsed.data.durationMin / 60);
  const openSet = new Set(dayInfo.openHours);
  let fitsSchedule = dayInfo.isWorkingDay;
  for (let offset = 0; offset < neededHours; offset++) {
    if (!openSet.has(parsed.data.hour + offset)) {
      fitsSchedule = false;
      break;
    }
  }

  const isOffSchedule = !fitsSchedule;
  if (isOffSchedule && !tutor.allowOffScheduleRequests) {
    res.status(400).json({ error: 'Репетитор принимает заявки только в открытые окна рабочего графика' });
    return;
  }

  const price = Math.round((tutor.hourlyRate * parsed.data.durationMin) / 60);
  const requestExpiresAt = computeRequestExpiresAt(startTime, tutor.requestLeadHours);

  const studentProfile = await prisma.studentProfile.findUnique({ where: { id: req.user.studentProfileId } });
  if (!studentProfile) {
    res.status(404).json({ error: 'Профиль ученика не найден' });
    return;
  }

  if (!studentProfile.tutorId) {
    await prisma.studentProfile.update({
      where: { id: studentProfile.id },
      data: { tutorId: tutor.id },
    });
  }

  const lesson = await prisma.lesson.create({
    data: {
      tutorId: tutor.id,
      studentId: studentProfile.id,
      subject: parsed.data.subject,
      topicTitle: parsed.data.topicTitle ?? `Занятие по предмету «${parsed.data.subject}»`,
      startTime,
      durationMin: parsed.data.durationMin,
      price,
      status: 'REQUESTED',
      isOffSchedule,
      requestExpiresAt,
      studentComment: parsed.data.studentComment?.trim() || null,
      billingStatus: 'NOT_REQUIRED',
    },
  });

  res.status(201).json(lesson);
});
