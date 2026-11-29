import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import {
  buildForgettingCurveSeries,
  evaluateStudentTopics,
  updateStabilityAfterReview,
} from '../math/forgettingCurve.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const studentsRouter = Router();

studentsRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  const students = await prisma.studentProfile.findMany({
    where: tutorId ? { tutorId } : undefined,
    include: {
      user: { select: { fullName: true, email: true } },
      lessons: { select: { status: true, score: true } },
      topicMastery: true,
      payments: { select: { amount: true, status: true } },
    },
  });

  const payload = students.map((s) => {
    const completed = s.lessons.filter((l) => l.status === 'COMPLETED');
    const scored = completed.filter((l) => l.score !== null);
    const avgScore =
      scored.length > 0 ? Math.round(scored.reduce((a, b) => a + (b.score ?? 0), 0) / scored.length) : 0;

    const evaluatedTopics = evaluateStudentTopics(s.topicMastery, s.retentionThreshold);
    const needsReviewCount = evaluatedTopics.filter((t) => t.needsReview).length;
    const pendingPayments = s.payments
      .filter((p) => p.status === 'PENDING')
      .reduce((acc, p) => acc + p.amount, 0);

    return {
      id: s.id,
      fullName: s.user.fullName,
      email: s.user.email,
      grade: s.grade,
      goal: s.goal,
      retentionThreshold: s.retentionThreshold,
      lessonsCompleted: completed.length,
      avgScore,
      needsReviewCount,
      pendingPayments,
    };
  });

  res.json(payload);
});

studentsRouter.get('/:id', requireAuth, async (req, res) => {
  const thresholdOverride = req.query.threshold ? Number(req.query.threshold) : undefined;
  const requestedTopicId = typeof req.query.topicId === 'string' ? req.query.topicId : undefined;

  const student = await prisma.studentProfile.findUnique({
    where: { id: String(req.params.id) },
    include: {
      user: { select: { fullName: true, email: true } },
      lessons: { orderBy: { startTime: 'desc' }, take: 15 },
      homeworks: { orderBy: { dueDate: 'desc' }, take: 15 },
      topicMastery: true,
    },
  });

  if (!student) {
    res.status(404).json({ error: 'Ученик не найден' });
    return;
  }

  const threshold =
    thresholdOverride && !Number.isNaN(thresholdOverride)
      ? Math.max(0.1, Math.min(0.95, thresholdOverride))
      : student.retentionThreshold;

  const evaluatedTopics = evaluateStudentTopics(student.topicMastery, threshold);
  const focusTopic = evaluatedTopics.find((t) => t.id === requestedTopicId) ?? evaluatedTopics[0];
  const forgettingCurve = buildForgettingCurveSeries(
    focusTopic ? focusTopic.stabilityDays : 5,
    21,
    threshold,
  );

  res.json({
    id: student.id,
    fullName: student.user.fullName,
    email: student.user.email,
    grade: student.grade,
    goal: student.goal,
    retentionThreshold: threshold,
    lessons: student.lessons,
    homeworks: student.homeworks,
    topics: evaluatedTopics,
    focusTopicId: focusTopic?.id ?? null,
    forgettingCurve,
  });
});

studentsRouter.post('/:id/homeworks', requireAuth, async (req: AuthedRequest, res) => {
  if (req.user?.role !== 'TUTOR') {
    res.status(403).json({ error: 'Выдавать домашние задания может только репетитор' });
    return;
  }

  const schema = z.object({
    title: z.string().min(2),
    description: z.string().min(2),
    dueDays: z.number().int().min(1).max(30).default(3),
    lessonId: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Укажите название и описание задания' });
    return;
  }

  const studentId = String(req.params.id);
  const student = await prisma.studentProfile.findUnique({ where: { id: studentId } });
  if (!student) {
    res.status(404).json({ error: 'Ученик не найден' });
    return;
  }

  let lessonId = parsed.data.lessonId;
  if (!lessonId) {
    const latestLesson = await prisma.lesson.findFirst({
      where: { studentId },
      orderBy: { startTime: 'desc' },
    });
    if (latestLesson) {
      lessonId = latestLesson.id;
    } else {
      const createdLesson = await prisma.lesson.create({
        data: {
          tutorId: student.tutorId,
          studentId,
          subject: 'Математика',
          topicTitle: parsed.data.title,
          startTime: new Date(),
          price: 2000,
          status: 'COMPLETED',
        },
      });
      lessonId = createdLesson.id;
    }
  }

  const dueDate = new Date(Date.now() + parsed.data.dueDays * 24 * 60 * 60 * 1000);
  const hw = await prisma.homework.create({
    data: {
      lessonId,
      studentId,
      title: parsed.data.title,
      description: parsed.data.description,
      status: 'ASSIGNED',
      dueDate,
    },
  });

  res.status(201).json(hw);
});

studentsRouter.post('/:id/topics/:topicId/review', requireAuth, async (req, res) => {
  const schema = z.object({ scorePercent: z.number().min(0).max(100).default(88) });
  const parsed = schema.safeParse(req.body ?? {});
  const scorePercent = parsed.success ? parsed.data.scorePercent : 88;

  const topic = await prisma.topicMastery.findFirst({
    where: { id: String(req.params.topicId), studentId: String(req.params.id) },
  });

  if (!topic) {
    res.status(404).json({ error: 'Тема не найдена' });
    return;
  }

  const nextStability = updateStabilityAfterReview(topic.stabilityDays, scorePercent);
  const updated = await prisma.topicMastery.update({
    where: { id: topic.id },
    data: {
      stabilityDays: nextStability,
      lastReviewedAt: new Date(),
      masteryScore: Math.round((topic.masteryScore + scorePercent) / 2),
    },
  });

  res.json(updated);
});

studentsRouter.patch('/:id/threshold', requireAuth, async (req, res) => {
  const schema = z.object({ retentionThreshold: z.number().min(0.2).max(0.95) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Порог должен быть от 0.2 до 0.95' });
    return;
  }

  const updated = await prisma.studentProfile.update({
    where: { id: String(req.params.id) },
    data: { retentionThreshold: parsed.data.retentionThreshold },
  });

  res.json({ retentionThreshold: updated.retentionThreshold });
});
