import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { studentBelongsToTutorWhere, tutorHasStudentAccess } from '../lib/access.js';
import { prisma } from '../lib/prisma.js';
import { expireOverdueRequests } from '../lib/schedule.js';
import {
  buildForgettingCurveSeries,
  evaluateStudentTopics,
  updateStabilityAfterReview,
} from '../math/forgettingCurve.js';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth.js';

export const studentsRouter = Router();

studentsRouter.get('/', requireAuth, requireRole('TUTOR'), async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  if (!tutorId) {
    res.status(403).json({ error: 'Профиль репетитора не найден' });
    return;
  }

  await expireOverdueRequests(tutorId);

  const students = await prisma.studentProfile.findMany({
    where: studentBelongsToTutorWhere(tutorId),
    include: {
      user: { select: { fullName: true, email: true } },
      lessons: {
        where: { tutorId },
        select: { status: true, score: true, price: true, billingStatus: true },
      },
      topicMastery: true,
    },
  });

  const payload = students.map((s) => {
    const completed = s.lessons.filter((l) => l.status === 'COMPLETED');
    const scored = completed.filter((l) => l.score !== null);
    const avgScore =
      scored.length > 0 ? Math.round(scored.reduce((a, b) => a + (b.score ?? 0), 0) / scored.length) : 0;

    const evaluatedTopics = evaluateStudentTopics(s.topicMastery, s.retentionThreshold);
    const needsReviewCount = evaluatedTopics.filter((t) => t.needsReview).length;

    const unpaidLessons = completed.filter((l) => l.billingStatus === 'UNPAID');
    const reportedLessons = completed.filter((l) => l.billingStatus === 'PAYMENT_REPORTED');
    const unpaidAmount = unpaidLessons.reduce((acc, l) => acc + l.price, 0);
    const reportedAmount = reportedLessons.reduce((acc, l) => acc + l.price, 0);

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
      unpaidCount: unpaidLessons.length,
      unpaidAmount,
      reportedAmount,
      pendingPayments: unpaidAmount + reportedAmount,
    };
  });

  res.json(payload);
});

studentsRouter.post('/', requireAuth, requireRole('TUTOR'), async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  if (!tutorId) {
    res.status(403).json({ error: 'Добавлять учеников может только репетитор' });
    return;
  }

  const schema = z.object({
    fullName: z.string().min(2),
    email: z.string().email(),
    grade: z.string().min(1).default('11 класс'),
    goal: z.string().min(2).default('Подготовка к экзамену'),
    password: z.string().min(6).default('student1234'),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Проверьте ФИО, email, класс и цель обучения' });
    return;
  }

  const existing = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (existing) {
    res.status(409).json({ error: 'Пользователь с таким email уже существует' });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const createdUser = await prisma.user.create({
    data: {
      email: parsed.data.email,
      passwordHash,
      fullName: parsed.data.fullName,
      role: 'STUDENT',
    },
  });

  const sp = await prisma.studentProfile.create({
    data: {
      userId: createdUser.id,
      tutorId,
      grade: parsed.data.grade,
      goal: parsed.data.goal,
    },
  });

  res.status(201).json({
    id: sp.id,
    fullName: createdUser.fullName,
    email: createdUser.email,
    grade: sp.grade,
    goal: sp.goal,
  });
});

studentsRouter.get('/:id', requireAuth, async (req: AuthedRequest, res) => {
  const studentId = String(req.params.id);
  const isSelf = req.user?.role === 'STUDENT' && req.user.studentProfileId === studentId;
  const tutorId = req.user?.role === 'TUTOR' ? req.user.tutorProfileId : undefined;
  const isAuthorizedTutor = Boolean(tutorId && (await tutorHasStudentAccess(tutorId, studentId)));

  if (!isSelf && !isAuthorizedTutor) {
    res.status(403).json({ error: 'Нет доступа к карточке этого ученика' });
    return;
  }

  const thresholdOverride = req.query.threshold ? Number(req.query.threshold) : undefined;
  const requestedTopicId = typeof req.query.topicId === 'string' ? req.query.topicId : undefined;

  await expireOverdueRequests(tutorId);

  const student = await prisma.studentProfile.findUnique({
    where: { id: studentId },
    include: {
      user: { select: { fullName: true, email: true } },
      lessons: {
        where: tutorId ? { tutorId } : undefined,
        orderBy: { startTime: 'desc' },
        take: 25,
      },
      homeworks: { orderBy: { dueDate: 'desc' }, take: 20 },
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

studentsRouter.post('/:id/homeworks', requireAuth, requireRole('TUTOR'), async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  const studentId = String(req.params.id);

  if (!tutorId || !(await tutorHasStudentAccess(tutorId, studentId))) {
    res.status(403).json({ error: 'Нет доступа к выдаче ДЗ этому ученику' });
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

  let lessonId: string | null = parsed.data.lessonId ?? null;
  if (!lessonId) {
    const latestLesson = await prisma.lesson.findFirst({
      where: { studentId, tutorId },
      orderBy: { startTime: 'desc' },
    });
    lessonId = latestLesson?.id ?? null;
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

studentsRouter.post(
  '/:id/topics/:topicId/review',
  requireAuth,
  requireRole('TUTOR'),
  async (req: AuthedRequest, res) => {
    const tutorId = req.user?.tutorProfileId;
    const studentId = String(req.params.id);

    if (!tutorId || !(await tutorHasStudentAccess(tutorId, studentId))) {
      res.status(403).json({ error: 'Нет доступа к темам этого ученика' });
      return;
    }

    const schema = z.object({ scorePercent: z.number().min(0).max(100).default(88) });
    const parsed = schema.safeParse(req.body ?? {});
    const scorePercent = parsed.success ? parsed.data.scorePercent : 88;

    const topic = await prisma.topicMastery.findFirst({
      where: { id: String(req.params.topicId), studentId },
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
  },
);

studentsRouter.patch(
  '/:id/threshold',
  requireAuth,
  requireRole('TUTOR'),
  async (req: AuthedRequest, res) => {
    const tutorId = req.user?.tutorProfileId;
    const studentId = String(req.params.id);

    if (!tutorId || !(await tutorHasStudentAccess(tutorId, studentId))) {
      res.status(403).json({ error: 'Нет доступа к настройкам этого ученика' });
      return;
    }

    const schema = z.object({ retentionThreshold: z.number().min(0.2).max(0.95) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Порог должен быть от 0.2 до 0.95' });
      return;
    }

    const updated = await prisma.studentProfile.update({
      where: { id: studentId },
      data: { retentionThreshold: parsed.data.retentionThreshold },
    });

    res.json({ retentionThreshold: updated.retentionThreshold });
  },
);
