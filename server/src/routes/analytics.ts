import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import {
  buildForgettingCurveSeries,
  evaluateStudentTopics,
  updateStabilityAfterReview,
} from '../math/forgettingCurve.js';
import { buildRevenueForecast } from '../math/revenueForecast.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const analyticsRouter = Router();

analyticsRouter.get('/dashboard', requireAuth, async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  const tutor = tutorId
    ? await prisma.tutorProfile.findUnique({ where: { id: tutorId } })
    : await prisma.tutorProfile.findFirst();

  if (!tutor) {
    res.status(404).json({ error: 'Профиль репетитора не найден' });
    return;
  }

  const alpha = req.query.alpha ? Number(req.query.alpha) : tutor.emaAlpha;
  const rateMultiplier = req.query.rateMultiplier ? Number(req.query.rateMultiplier) : 1;
  const extraWeeklyLessons = req.query.extraLessons ? Number(req.query.extraLessons) : 0;

  const [lessons, students, pendingHomeworks, pendingPayments] = await Promise.all([
    prisma.lesson.findMany({
      where: { tutorId: tutor.id },
      include: { student: { include: { user: { select: { fullName: true } } } } },
      orderBy: { startTime: 'asc' },
    }),
    prisma.studentProfile.findMany({
      where: { tutorId: tutor.id },
      include: { topicMastery: true, user: { select: { fullName: true } } },
    }),
    prisma.homework.findMany({
      where: { student: { tutorId: tutor.id }, status: 'SUBMITTED' },
      include: {
        student: { include: { user: { select: { fullName: true } } } },
        lesson: { select: { topicTitle: true, subject: true } },
      },
      orderBy: { dueDate: 'asc' },
    }),
    prisma.payment.aggregate({
      where: { tutorId: tutor.id, status: 'PENDING' },
      _sum: { amount: true },
      _count: true,
    }),
  ]);

  const completed = lessons.filter((l) => l.status === 'COMPLETED');
  const scheduled = lessons.filter((l) => l.status === 'SCHEDULED');

  // Group completed lessons into ISO-week buckets (chronological order)
  const weeklyBuckets = new Map<string, { revenue: number; count: number; minDate: number }>();
  for (const lesson of completed) {
    const d = new Date(lesson.startTime);
    const day = d.getUTCDay() || 7;
    const monday = new Date(d);
    monday.setUTCDate(d.getUTCDate() - day + 1);
    const key = monday.toISOString().slice(5, 10); // MM-DD
    const existing = weeklyBuckets.get(key) ?? { revenue: 0, count: 0, minDate: monday.getTime() };
    existing.revenue += lesson.price;
    existing.count += 1;
    weeklyBuckets.set(key, existing);
  }

  const history = Array.from(weeklyBuckets.entries())
    .sort((a, b) => a[1].minDate - b[1].minDate)
    .map(([label, val]) => ({
      weekLabel: label,
      revenue: val.revenue,
      lessonsCount: val.count,
    }));

  const forecast = buildRevenueForecast(history, 4, {
    alpha: Number.isNaN(alpha) ? 0.4 : alpha,
    rateMultiplier: Number.isNaN(rateMultiplier) ? 1 : rateMultiplier,
    extraWeeklyLessons: Number.isNaN(extraWeeklyLessons) ? 0 : extraWeeklyLessons,
    avgLessonPrice: tutor.hourlyRate,
  });

  // Collect topics requiring attention across all students
  const alertTopics = students.flatMap((st) =>
    evaluateStudentTopics(st.topicMastery, st.retentionThreshold)
      .filter((t) => t.needsReview)
      .map((t) => ({
        studentId: st.id,
        studentName: st.user.fullName,
        topicName: t.topicName,
        retentionPercent: t.retentionPercent,
      })),
  );

  const totalRevenue = completed.reduce((acc, l) => acc + l.price, 0);

  res.json({
    kpis: {
      totalRevenue,
      activeStudents: students.length,
      completedLessons: completed.length,
      upcomingLessons: scheduled.length,
      hourlyRate: tutor.hourlyRate,
      alertsCount: alertTopics.length,
      pendingHomeworksCount: pendingHomeworks.length,
      pendingPaymentsTotal: pendingPayments._sum.amount ?? 0,
    },
    upcomingLessons: scheduled.slice(0, 5).map((l) => ({
      id: l.id,
      studentId: l.studentId,
      studentName: l.student.user.fullName,
      subject: l.subject,
      topicTitle: l.topicTitle,
      startTime: l.startTime,
      price: l.price,
    })),
    pendingHomeworks: pendingHomeworks.map((hw) => ({
      id: hw.id,
      studentId: hw.studentId,
      studentName: hw.student.user.fullName,
      title: hw.title,
      description: hw.description,
      dueDate: hw.dueDate,
      subject: hw.lesson.subject,
      topicTitle: hw.lesson.topicTitle,
    })),
    forecast,
    alertTopics: alertTopics.slice(0, 6),
  });
});

analyticsRouter.get('/student-cabinet', requireAuth, async (req: AuthedRequest, res) => {
  let student = req.user?.studentProfileId
    ? await prisma.studentProfile.findUnique({
        where: { id: req.user.studentProfileId },
        include: {
          user: { select: { fullName: true } },
          tutor: { include: { user: { select: { fullName: true } } } },
          lessons: { orderBy: { startTime: 'asc' } },
          homeworks: { orderBy: { dueDate: 'asc' } },
          topicMastery: true,
          payments: { orderBy: { paidAt: 'desc' }, take: 5 },
        },
      })
    : null;

  if (!student) {
    student = await prisma.studentProfile.findFirst({
      include: {
        user: { select: { fullName: true } },
        tutor: { include: { user: { select: { fullName: true } } } },
        lessons: { orderBy: { startTime: 'asc' } },
        homeworks: { orderBy: { dueDate: 'asc' } },
        topicMastery: true,
        payments: { orderBy: { paidAt: 'desc' }, take: 5 },
      },
    });
  }

  if (!student) {
    res.status(404).json({ error: 'Профиль ученика не найден' });
    return;
  }

  const topics = evaluateStudentTopics(student.topicMastery, student.retentionThreshold);
  const requestedTopicId = typeof req.query.topicId === 'string' ? req.query.topicId : undefined;
  const focusTopic = topics.find((t) => t.id === requestedTopicId) ?? topics[0];
  const forgettingCurve = buildForgettingCurveSeries(
    focusTopic ? focusTopic.stabilityDays : 5,
    21,
    student.retentionThreshold,
  );

  const totalPaid = student.payments
    .filter((p) => p.status === 'PAID')
    .reduce((acc, p) => acc + p.amount, 0);
  const totalPending = student.payments
    .filter((p) => p.status === 'PENDING')
    .reduce((acc, p) => acc + p.amount, 0);

  res.json({
    student: {
      id: student.id,
      fullName: student.user.fullName,
      grade: student.grade,
      goal: student.goal,
      tutorId: student.tutorId,
      tutorName: student.tutor.user.fullName,
      retentionThreshold: student.retentionThreshold,
    },
    upcomingLessons: student.lessons.filter((l) => l.status === 'SCHEDULED'),
    completedLessons: student.lessons.filter((l) => l.status === 'COMPLETED').slice(-5).reverse(),
    homeworks: student.homeworks,
    topics,
    focusTopicId: focusTopic?.id ?? null,
    forgettingCurve,
    paymentSummary: {
      totalPaid,
      totalPending,
      recentPayments: student.payments,
    },
  });
});

analyticsRouter.patch('/homeworks/:id/submit', requireAuth, async (req, res) => {
  const updated = await prisma.homework.update({
    where: { id: String(req.params.id) },
    data: { status: 'SUBMITTED' },
  });
  res.json(updated);
});

analyticsRouter.patch('/homeworks/:id/grade', requireAuth, async (req: AuthedRequest, res) => {
  if (req.user?.role !== 'TUTOR') {
    res.status(403).json({ error: 'Оценивать ДЗ может только репетитор' });
    return;
  }

  const schema = z.object({ grade: z.number().int().min(0).max(100) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Оценка должна быть от 0 до 100' });
    return;
  }

  const hw = await prisma.homework.findUnique({
    where: { id: String(req.params.id) },
    include: { lesson: true },
  });

  if (!hw) {
    res.status(404).json({ error: 'Домашнее задание не найдено' });
    return;
  }

  const updated = await prisma.homework.update({
    where: { id: hw.id },
    data: { status: 'GRADED', grade: parsed.data.grade },
  });

  // Reinforce matching Ebbinghaus topic stability after successful homework grading
  const candidateTopics = await prisma.topicMastery.findMany({
    where: { studentId: hw.studentId },
  });
  const matchingTopic =
    candidateTopics.find(
      (t) =>
        hw.title.toLowerCase().includes(t.topicName.split(':')[0].toLowerCase()) ||
        t.topicName.toLowerCase().includes(hw.lesson.topicTitle.toLowerCase()),
    ) ?? candidateTopics.find((t) => t.subject === hw.lesson.subject);

  if (matchingTopic) {
    const nextStability = updateStabilityAfterReview(matchingTopic.stabilityDays, parsed.data.grade);
    await prisma.topicMastery.update({
      where: { id: matchingTopic.id },
      data: {
        stabilityDays: nextStability,
        lastReviewedAt: new Date(),
        masteryScore: Math.round((matchingTopic.masteryScore + parsed.data.grade) / 2),
      },
    });
  }

  res.json(updated);
});
