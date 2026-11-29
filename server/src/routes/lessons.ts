import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { updateStabilityAfterReview } from '../math/forgettingCurve.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const lessonsRouter = Router();

lessonsRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const where =
    req.user?.role === 'TUTOR' && req.user.tutorProfileId
      ? { tutorId: req.user.tutorProfileId }
      : req.user?.studentProfileId
        ? { studentId: req.user.studentProfileId }
        : undefined;

  const lessons = await prisma.lesson.findMany({
    where,
    include: {
      student: { include: { user: { select: { fullName: true } } } },
      tutor: { include: { user: { select: { fullName: true } } } },
    },
    orderBy: { startTime: 'asc' },
  });

  res.json(
    lessons.map((l) => ({
      id: l.id,
      subject: l.subject,
      topicTitle: l.topicTitle,
      startTime: l.startTime,
      durationMin: l.durationMin,
      price: l.price,
      status: l.status,
      score: l.score,
      notes: l.notes,
      studentId: l.studentId,
      studentName: l.student.user.fullName,
      tutorName: l.tutor.user.fullName,
    })),
  );
});

lessonsRouter.post('/', requireAuth, async (req: AuthedRequest, res) => {
  const schema = z.object({
    studentId: z.string().min(1),
    subject: z.string().min(2),
    topicTitle: z.string().min(2),
    startTime: z.string().datetime(),
    durationMin: z.number().int().min(30).max(180).default(60),
    price: z.number().int().positive().optional(),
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

  const tutor = await prisma.tutorProfile.findUnique({ where: { id: tutorId } });
  const start = new Date(parsed.data.startTime);

  const conflict = await prisma.lesson.findFirst({
    where: { tutorId, startTime: start, status: { not: 'CANCELLED' } },
  });
  if (conflict) {
    res.status(409).json({ error: 'Конфликт расписания: на это время уже назначен урок' });
    return;
  }

  const lesson = await prisma.lesson.create({
    data: {
      tutorId,
      studentId: parsed.data.studentId,
      subject: parsed.data.subject,
      topicTitle: parsed.data.topicTitle,
      startTime: start,
      durationMin: parsed.data.durationMin,
      price: parsed.data.price ?? tutor?.hourlyRate ?? 2000,
    },
  });

  res.status(201).json(lesson);
});

lessonsRouter.patch('/:id', requireAuth, async (req, res) => {
  const schema = z.object({
    status: z.enum(['SCHEDULED', 'COMPLETED', 'CANCELLED']).optional(),
    score: z.number().int().min(0).max(100).optional(),
    notes: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректные данные обновления' });
    return;
  }

  const updated = await prisma.lesson.update({
    where: { id: String(req.params.id) },
    data: parsed.data,
  });

  if (parsed.data.status === 'COMPLETED' && parsed.data.score !== undefined) {
    const topics = await prisma.topicMastery.findMany({
      where: { studentId: updated.studentId },
    });
    const matched = topics.find(
      (t) =>
        updated.topicTitle.toLowerCase().includes(t.topicName.split(':')[0].toLowerCase()) ||
        t.topicName.toLowerCase().includes(updated.topicTitle.toLowerCase()),
    );
    if (matched) {
      const nextStability = updateStabilityAfterReview(matched.stabilityDays, parsed.data.score);
      await prisma.topicMastery.update({
        where: { id: matched.id },
        data: {
          stabilityDays: nextStability,
          lastReviewedAt: new Date(),
          masteryScore: Math.round((matched.masteryScore + parsed.data.score) / 2),
        },
      });
    }
  }

  res.json(updated);
});
