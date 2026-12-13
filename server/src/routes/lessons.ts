import { Router } from 'express';
import { z } from 'zod';
import { upsertStudentTopicReview } from '../lib/access.js';
import { prisma } from '../lib/prisma.js';
import { expireOverdueRequests, hasIntervalOverlap } from '../lib/schedule.js';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth.js';

export const lessonsRouter = Router();

// Разрешённые переходы статусов урока (чтобы нельзя было, например, отменённый урок сделать проведённым)
const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  REQUESTED: ['SCHEDULED', 'REJECTED', 'CANCELLED'],
  SCHEDULED: ['COMPLETED', 'CANCELLED'],
};

lessonsRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const tutorId = req.user?.role === 'TUTOR' ? req.user.tutorProfileId : undefined;
  const studentId = req.user?.role === 'STUDENT' ? req.user.studentProfileId : undefined;

  if (!tutorId && !studentId) {
    res.status(403).json({ error: 'Профиль пользователя не найден' });
    return;
  }

  await expireOverdueRequests(tutorId);

  const statusFilter = typeof req.query.status === 'string' ? req.query.status : undefined;

  const lessons = await prisma.lesson.findMany({
    where: {
      ...(tutorId ? { tutorId } : { studentId }),
      ...(statusFilter ? { status: statusFilter as never } : {}),
    },
    include: {
      student: { include: { user: { select: { fullName: true } } } },
      tutor: { include: { user: { select: { fullName: true } } } },
    },
    orderBy: { startTime: 'asc' },
  });

  res.json(
    lessons.map((l) => ({
      id: l.id,
      tutorId: l.tutorId,
      subject: l.subject,
      topicTitle: l.topicTitle,
      startTime: l.startTime,
      durationMin: l.durationMin,
      price: l.price,
      status: l.status,
      isOffSchedule: l.isOffSchedule,
      requestExpiresAt: l.requestExpiresAt,
      studentComment: l.studentComment,
      tutorResponse: l.tutorResponse,
      billingStatus: l.billingStatus,
      paymentId: l.paymentId,
      score: l.score,
      notes: l.notes,
      studentId: l.studentId,
      studentName: l.student.user.fullName,
      tutorName: l.tutor.user.fullName,
    })),
  );
});

lessonsRouter.post('/', requireAuth, requireRole('TUTOR'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    studentId: z.string().min(1),
    subject: z.string().min(2),
    topicTitle: z.string().min(2),
    startTime: z.string().datetime(),
    durationMin: z.number().int().min(30).max(240).default(60),
    price: z.number().int().min(0).max(100000).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректные данные урока', details: parsed.error.flatten() });
    return;
  }

  const tutorId = req.user?.tutorProfileId;
  if (!tutorId) {
    res.status(403).json({ error: 'Только репетитор может создавать уроки напрямую' });
    return;
  }

  await expireOverdueRequests(tutorId);

  const [tutor, student] = await Promise.all([
    prisma.tutorProfile.findUnique({ where: { id: tutorId } }),
    prisma.studentProfile.findUnique({ where: { id: parsed.data.studentId } }),
  ]);
  if (!student) {
    res.status(404).json({ error: 'Ученик не найден' });
    return;
  }

  const start = new Date(parsed.data.startTime);

  const nearbyLessons = await prisma.lesson.findMany({
    where: {
      tutorId,
      status: { in: ['SCHEDULED', 'REQUESTED'] },
      startTime: {
        gte: new Date(start.getTime() - 4 * 3600 * 1000),
        lte: new Date(start.getTime() + 4 * 3600 * 1000),
      },
    },
    select: { startTime: true, durationMin: true },
  });

  if (hasIntervalOverlap(nearbyLessons, start, parsed.data.durationMin)) {
    res.status(409).json({ error: 'Конфликт расписания: выбранное время пересекается с другим уроком или заявкой' });
    return;
  }

  const computedDefaultPrice = Math.round(((tutor?.hourlyRate ?? 2000) * parsed.data.durationMin) / 60);

  const lesson = await prisma.lesson.create({
    data: {
      tutorId,
      studentId: student.id,
      subject: parsed.data.subject,
      topicTitle: parsed.data.topicTitle,
      startTime: start,
      durationMin: parsed.data.durationMin,
      price: parsed.data.price ?? computedDefaultPrice,
      status: 'SCHEDULED',
      billingStatus: 'NOT_REQUIRED',
    },
  });

  res.status(201).json(lesson);
});

lessonsRouter.patch('/:id', requireAuth, async (req: AuthedRequest, res) => {
  const schema = z.object({
    status: z.enum(['SCHEDULED', 'COMPLETED', 'CANCELLED', 'REJECTED']).optional(),
    score: z.number().int().min(0).max(100).optional(),
    topicTitle: z.string().min(2).max(160).optional(),
    notes: z.string().optional(),
    tutorResponse: z.string().max(400).optional(),
    price: z.number().int().min(0).max(100000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректные данные обновления' });
    return;
  }

  const existing = await prisma.lesson.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) {
    res.status(404).json({ error: 'Урок не найден' });
    return;
  }

  const isOwningTutor = req.user?.role === 'TUTOR' && req.user.tutorProfileId === existing.tutorId;
  const isOwningStudent = req.user?.role === 'STUDENT' && req.user.studentProfileId === existing.studentId;

  if (!isOwningTutor && !isOwningStudent) {
    res.status(403).json({ error: 'Нет прав на изменение этого занятия' });
    return;
  }

  if (isOwningStudent) {
    if (parsed.data.status !== 'CANCELLED') {
      res.status(403).json({ error: 'Ученик может только отозвать заявку или отменить занятие' });
      return;
    }
    if (existing.status === 'SCHEDULED' && existing.startTime.getTime() - Date.now() < 2 * 3600 * 1000) {
      res.status(400).json({ error: 'Отмена менее чем за 2 часа до урока возможна только через репетитора' });
      return;
    }
  }

  if (parsed.data.status && parsed.data.status !== existing.status) {
    const allowed = ALLOWED_TRANSITIONS[existing.status] ?? [];
    if (!allowed.includes(parsed.data.status)) {
      res.status(409).json({
        error: `Недопустимый переход статуса: ${existing.status} -> ${parsed.data.status}`,
      });
      return;
    }
  }

  if (
    parsed.data.status === 'SCHEDULED' &&
    existing.status === 'REQUESTED' &&
    existing.requestExpiresAt &&
    existing.requestExpiresAt.getTime() < Date.now()
  ) {
    await prisma.lesson.update({
      where: { id: existing.id },
      data: { status: 'EXPIRED', tutorResponse: 'Срок подтверждения заявки истёк' },
    });
    res.status(409).json({ error: 'Срок рассмотрения этой заявки уже истёк' });
    return;
  }

  // Как только репетитор завершил урок (COMPLETED), он автоматически попадает в корзину ученика (UNPAID)
  const nextPrice = parsed.data.price !== undefined ? parsed.data.price : existing.price;
  let nextBillingStatus = existing.billingStatus;
  if (parsed.data.status === 'COMPLETED' && existing.status !== 'COMPLETED') {
    nextBillingStatus = nextPrice > 0 ? 'UNPAID' : 'PAID';
  } else if (parsed.data.status === 'CANCELLED' || parsed.data.status === 'REJECTED') {
    nextBillingStatus = 'NOT_REQUIRED';
  }

  const updated = await prisma.lesson.update({
    where: { id: existing.id },
    data: {
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.score !== undefined ? { score: parsed.data.score } : {}),
      ...(parsed.data.topicTitle !== undefined ? { topicTitle: parsed.data.topicTitle.trim() } : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      ...(parsed.data.tutorResponse !== undefined ? { tutorResponse: parsed.data.tutorResponse } : {}),
      ...(parsed.data.price !== undefined ? { price: parsed.data.price } : {}),
      billingStatus: nextBillingStatus,
    },
  });

  if (parsed.data.status === 'COMPLETED' && parsed.data.score !== undefined) {
    await upsertStudentTopicReview({
      studentId: updated.studentId,
      subject: updated.subject,
      topicTitle: updated.topicTitle,
      scorePercent: parsed.data.score,
    });
  }

  res.json(updated);
});
