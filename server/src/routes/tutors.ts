import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { parseSubjects } from '../lib/subjects.js';
import { DEFAULT_SCORING_WEIGHTS, scoreDaySlots, type ScoringWeights } from '../math/slotScoring.js';

function parseScoringWeights(raw: string): Partial<ScoringWeights> {
  try {
    return JSON.parse(raw) as Partial<ScoringWeights>;
  } catch {
    return DEFAULT_SCORING_WEIGHTS;
  }
}

export const tutorsRouter = Router();

tutorsRouter.get('/', async (req, res) => {
  const subject = typeof req.query.subject === 'string' ? req.query.subject.trim() : '';
  const maxRate = req.query.maxRate ? Number(req.query.maxRate) : undefined;
  const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  const tutors = await prisma.tutorProfile.findMany({
    include: { user: { select: { fullName: true, email: true } } },
    orderBy: { rating: 'desc' },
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
      rating: t.rating,
      workStartHour: t.workStartHour,
      workEndHour: t.workEndHour,
    }));

  res.json(filtered);
});

tutorsRouter.get('/:id', async (req, res) => {
  const tutor = await prisma.tutorProfile.findUnique({
    where: { id: String(req.params.id) },
    include: {
      user: { select: { fullName: true, email: true } },
      _count: { select: { students: true, lessons: true } },
    },
  });

  if (!tutor) {
    res.status(404).json({ error: 'Репетитор не найден' });
    return;
  }

  res.json({
    id: tutor.id,
    fullName: tutor.user.fullName,
    bio: tutor.bio,
    experienceYears: tutor.experienceYears,
    subjects: parseSubjects(tutor.subjects),
    hourlyRate: tutor.hourlyRate,
    rating: tutor.rating,
    workStartHour: tutor.workStartHour,
    workEndHour: tutor.workEndHour,
    maxDailyLessons: tutor.maxDailyLessons,
    scoringWeights: parseScoringWeights(tutor.scoringWeightsJson),
    studentsCount: tutor._count.students,
    lessonsCount: tutor._count.lessons,
  });
});

tutorsRouter.get('/:id/slots', async (req, res) => {
  const dateStr =
    typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : new Date().toISOString().slice(0, 10);

  const tutor = await prisma.tutorProfile.findUnique({ where: { id: String(req.params.id) } });
  if (!tutor) {
    res.status(404).json({ error: 'Репетитор не найден' });
    return;
  }

  const dayStart = new Date(`${dateStr}T00:00:00.000Z`);
  const dayEnd = new Date(`${dateStr}T23:59:59.999Z`);

  const lessons = await prisma.lesson.findMany({
    where: {
      tutorId: tutor.id,
      status: { not: 'CANCELLED' },
      startTime: { gte: dayStart, lte: dayEnd },
    },
  });

  const bookedHours = lessons.map((l) => l.startTime.getUTCHours());
  const storedWeights = parseScoringWeights(tutor.scoringWeightsJson);

  const queryWeights: Partial<ScoringWeights> = {
    compactness: req.query.wCompactness !== undefined ? Number(req.query.wCompactness) : storedWeights.compactness,
    peak: req.query.wPeak !== undefined ? Number(req.query.wPeak) : storedWeights.peak,
    gapPenalty: req.query.wGap !== undefined ? Number(req.query.wGap) : storedWeights.gapPenalty,
    overloadPenalty:
      req.query.wOverload !== undefined ? Number(req.query.wOverload) : storedWeights.overloadPenalty,
  };

  const slots = scoreDaySlots({
    bookedHours,
    workStartHour: tutor.workStartHour,
    workEndHour: tutor.workEndHour,
    maxDailyLessons: tutor.maxDailyLessons,
    weights: queryWeights,
  });

  res.json({
    date: dateStr,
    bookedHours,
    weightsUsed: { ...DEFAULT_SCORING_WEIGHTS, ...queryWeights },
    slots,
  });
});

tutorsRouter.post('/:id/book', async (req, res) => {
  const bodySchema = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    hour: z.number().int().min(7).max(22),
    subject: z.string().min(2),
    topicTitle: z.string().min(2).optional(),
    studentName: z.string().min(2).optional(),
    studentProfileId: z.string().optional(),
  });

  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректные данные бронирования', details: parsed.error.flatten() });
    return;
  }

  const tutor = await prisma.tutorProfile.findUnique({ where: { id: String(req.params.id) } });
  if (!tutor) {
    res.status(404).json({ error: 'Репетитор не найден' });
    return;
  }

  const startTime = new Date(`${parsed.data.date}T${String(parsed.data.hour).padStart(2, '0')}:00:00.000Z`);

  const conflict = await prisma.lesson.findFirst({
    where: {
      tutorId: tutor.id,
      status: { not: 'CANCELLED' },
      startTime,
    },
  });
  if (conflict) {
    res.status(409).json({ error: 'Выбранный слот уже занят' });
    return;
  }

  let studentId = parsed.data.studentProfileId;
  if (!studentId) {
    const fallbackStudent = await prisma.studentProfile.findFirst({ where: { tutorId: tutor.id } });
    if (!fallbackStudent) {
      res.status(400).json({ error: 'Не найден профиль ученика для записи' });
      return;
    }
    studentId = fallbackStudent.id;
  }

  const lesson = await prisma.lesson.create({
    data: {
      tutorId: tutor.id,
      studentId,
      subject: parsed.data.subject,
      topicTitle: parsed.data.topicTitle ?? `Вводное занятие (${parsed.data.studentName ?? 'Ученик'})`,
      startTime,
      durationMin: 60,
      price: tutor.hourlyRate,
      status: 'SCHEDULED',
    },
  });

  res.status(201).json(lesson);
});
