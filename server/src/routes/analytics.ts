import { Router } from 'express';
import { z } from 'zod';
import {
  studentBelongsToTutorWhere,
  tutorHasStudentAccess,
  upsertStudentTopicReview,
} from '../lib/access.js';
import { prisma } from '../lib/prisma.js';
import { expireOverdueRequests, getMskWeekMonday } from '../lib/schedule.js';
import { buildForgettingCurveSeries, evaluateStudentTopics } from '../math/forgettingCurve.js';
import { buildRevenueForecast } from '../math/revenueForecast.js';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth.js';

export const analyticsRouter = Router();

analyticsRouter.get('/dashboard', requireAuth, requireRole('TUTOR'), async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  const tutor = tutorId ? await prisma.tutorProfile.findUnique({ where: { id: tutorId } }) : null;

  if (!tutor) {
    res.status(404).json({ error: 'Профиль репетитора не найден' });
    return;
  }

  await expireOverdueRequests(tutor.id);

  const alpha = req.query.alpha ? Number(req.query.alpha) : tutor.emaAlpha;
  const rateMultiplier = req.query.rateMultiplier ? Number(req.query.rateMultiplier) : 1;
  const extraWeeklyLessons = req.query.extraLessons ? Number(req.query.extraLessons) : 0;

  const [lessons, students, pendingHomeworks, reportedPayments, paidPayments] = await Promise.all([
    prisma.lesson.findMany({
      where: { tutorId: tutor.id },
      include: { student: { include: { user: { select: { fullName: true } } } } },
      orderBy: { startTime: 'asc' },
    }),
    prisma.studentProfile.findMany({
      where: studentBelongsToTutorWhere(tutor.id),
      include: { topicMastery: true, user: { select: { fullName: true } } },
    }),
    prisma.homework.findMany({
      where: { student: studentBelongsToTutorWhere(tutor.id), status: 'SUBMITTED' },
      include: {
        student: { include: { user: { select: { fullName: true } } } },
        lesson: { select: { topicTitle: true, subject: true } },
      },
      orderBy: { dueDate: 'asc' },
    }),
    prisma.payment.findMany({
      where: { tutorId: tutor.id, status: 'REPORTED' },
      include: {
        student: { include: { user: { select: { fullName: true } } } },
        lessons: {
          select: { id: true, topicTitle: true, startTime: true, durationMin: true, price: true },
          orderBy: { startTime: 'asc' },
        },
      },
      orderBy: { paidAt: 'desc' },
    }),
    prisma.payment.aggregate({
      where: { tutorId: tutor.id, status: 'PAID' },
      _sum: { amount: true },
    }),
  ]);

  const completed = lessons.filter((l) => l.status === 'COMPLETED');
  const scheduled = lessons.filter((l) => l.status === 'SCHEDULED');
  const requested = lessons.filter((l) => l.status === 'REQUESTED');
  const unpaidCompleted = completed.filter((l) => l.billingStatus === 'UNPAID');

  const weeklyBuckets = new Map<string, { revenue: number; count: number; minDate: number }>();
  for (const lesson of completed) {
    const { key, minDate } = getMskWeekMonday(new Date(lesson.startTime));
    const existing = weeklyBuckets.get(key) ?? { revenue: 0, count: 0, minDate };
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

  const unpaidMap = new Map<
    string,
    {
      studentId: string;
      studentName: string;
      totalAmount: number;
      lessonsCount: number;
      lessons: { id: string; topicTitle: string; startTime: Date; price: number }[];
    }
  >();
  for (const l of unpaidCompleted) {
    const cur = unpaidMap.get(l.studentId) ?? {
      studentId: l.studentId,
      studentName: l.student.user.fullName,
      totalAmount: 0,
      lessonsCount: 0,
      lessons: [],
    };
    cur.totalAmount += l.price;
    cur.lessonsCount += 1;
    cur.lessons.push({ id: l.id, topicTitle: l.topicTitle, startTime: l.startTime, price: l.price });
    unpaidMap.set(l.studentId, cur);
  }

  const totalRevenue = completed.reduce((acc, l) => acc + l.price, 0);
  const unpaidCartTotal = unpaidCompleted.reduce((acc, l) => acc + l.price, 0);
  const reportedPaymentsTotal = reportedPayments.reduce((acc, p) => acc + p.amount, 0);

  res.json({
    kpis: {
      totalRevenue,
      confirmedPaidTotal: paidPayments._sum.amount ?? 0,
      unpaidCartTotal,
      reportedPaymentsTotal,
      pendingPaymentsTotal: unpaidCartTotal + reportedPaymentsTotal,
      activeStudents: students.length,
      completedLessons: completed.length,
      upcomingLessons: scheduled.length,
      pendingRequestsCount: requested.length,
      hourlyRate: tutor.hourlyRate,
      alertsCount: alertTopics.length,
      pendingHomeworksCount: pendingHomeworks.length,
    },
    pendingRequests: requested.map((l) => ({
      id: l.id,
      studentId: l.studentId,
      studentName: l.student.user.fullName,
      subject: l.subject,
      topicTitle: l.topicTitle,
      startTime: l.startTime,
      durationMin: l.durationMin,
      price: l.price,
      isOffSchedule: l.isOffSchedule,
      requestExpiresAt: l.requestExpiresAt,
      studentComment: l.studentComment,
    })),
    reportedPayments: reportedPayments.map((p) => ({
      id: p.id,
      studentId: p.studentId,
      studentName: p.student.user.fullName,
      amount: p.amount,
      lessonsCount: p.lessonsCount,
      comment: p.comment,
      paidAt: p.paidAt,
      lessons: p.lessons,
    })),
    unpaidByStudent: Array.from(unpaidMap.values()),
    upcomingLessons: scheduled.slice(0, 6).map((l) => ({
      id: l.id,
      studentId: l.studentId,
      studentName: l.student.user.fullName,
      subject: l.subject,
      topicTitle: l.topicTitle,
      startTime: l.startTime,
      durationMin: l.durationMin,
      price: l.price,
    })),
    pendingHomeworks: pendingHomeworks.map((hw) => ({
      id: hw.id,
      studentId: hw.studentId,
      studentName: hw.student.user.fullName,
      title: hw.title,
      description: hw.description,
      submissionNote: hw.submissionNote,
      dueDate: hw.dueDate,
      subject: hw.lesson?.subject ?? 'Математика',
      topicTitle: hw.lesson?.topicTitle ?? hw.title,
    })),
    forecast,
    alertTopics: alertTopics.slice(0, 6),
  });
});

analyticsRouter.get('/student-cabinet', requireAuth, requireRole('STUDENT'), async (req: AuthedRequest, res) => {
  await expireOverdueRequests();

  const studentProfileId = req.user?.studentProfileId;
  if (!studentProfileId) {
    res.status(404).json({ error: 'Профиль ученика не найден' });
    return;
  }

  const student = await prisma.studentProfile.findUnique({
    where: { id: studentProfileId },
    include: {
      user: { select: { fullName: true } },
      tutor: { include: { user: { select: { fullName: true } } } },
      lessons: {
        include: {
          tutor: { include: { user: { select: { fullName: true } } } },
        },
        orderBy: { startTime: 'asc' },
      },
      homeworks: { orderBy: { dueDate: 'asc' } },
      topicMastery: true,
      payments: {
        include: {
          tutor: { include: { user: { select: { fullName: true } } } },
          lessons: { select: { id: true, topicTitle: true, startTime: true, price: true } },
        },
        orderBy: { paidAt: 'desc' },
        take: 15,
      },
    },
  });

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

  const cartByTutor = new Map<
    string,
    {
      tutorId: string;
      tutorName: string;
      paymentPhone: string;
      paymentBank: string;
      unpaidLessons: {
        id: string;
        subject: string;
        topicTitle: string;
        startTime: Date;
        durationMin: number;
        price: number;
      }[];
      reportedLessonsCount: number;
      reportedAmount: number;
    }
  >();

  for (const l of student.lessons) {
    if (l.status !== 'COMPLETED') continue;
    if (l.billingStatus !== 'UNPAID' && l.billingStatus !== 'PAYMENT_REPORTED') continue;
    const group = cartByTutor.get(l.tutorId) ?? {
      tutorId: l.tutorId,
      tutorName: l.tutor.user.fullName,
      paymentPhone: l.tutor.paymentPhone,
      paymentBank: l.tutor.paymentBank,
      unpaidLessons: [],
      reportedLessonsCount: 0,
      reportedAmount: 0,
    };
    if (l.billingStatus === 'UNPAID') {
      group.unpaidLessons.push({
        id: l.id,
        subject: l.subject,
        topicTitle: l.topicTitle,
        startTime: l.startTime,
        durationMin: l.durationMin,
        price: l.price,
      });
    } else {
      group.reportedLessonsCount += 1;
      group.reportedAmount += l.price;
    }
    cartByTutor.set(l.tutorId, group);
  }

  const totalPaid = student.payments
    .filter((p) => p.status === 'PAID')
    .reduce((acc, p) => acc + p.amount, 0);
  const totalReported = student.payments
    .filter((p) => p.status === 'REPORTED')
    .reduce((acc, p) => acc + p.amount, 0);
  const totalUnpaid = student.lessons
    .filter((l) => l.status === 'COMPLETED' && l.billingStatus === 'UNPAID')
    .reduce((acc, l) => acc + l.price, 0);

  res.json({
    student: {
      id: student.id,
      fullName: student.user.fullName,
      grade: student.grade,
      goal: student.goal,
      tutorId: student.tutorId,
      tutorName: student.tutor?.user.fullName ?? null,
      retentionThreshold: student.retentionThreshold,
    },
    requests: student.lessons
      .filter((l) => l.status === 'REQUESTED' || l.status === 'REJECTED' || l.status === 'EXPIRED')
      .slice(-10)
      .reverse()
      .map((l) => ({
        id: l.id,
        tutorId: l.tutorId,
        tutorName: l.tutor.user.fullName,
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
      })),
    upcomingLessons: student.lessons
      .filter((l) => l.status === 'SCHEDULED')
      .map((l) => ({
        id: l.id,
        tutorId: l.tutorId,
        tutorName: l.tutor.user.fullName,
        subject: l.subject,
        topicTitle: l.topicTitle,
        startTime: l.startTime,
        durationMin: l.durationMin,
        price: l.price,
        status: l.status,
        isOffSchedule: l.isOffSchedule,
      })),
    completedLessons: student.lessons
      .filter((l) => l.status === 'COMPLETED')
      .slice(-8)
      .reverse()
      .map((l) => ({
        id: l.id,
        tutorId: l.tutorId,
        tutorName: l.tutor.user.fullName,
        subject: l.subject,
        topicTitle: l.topicTitle,
        startTime: l.startTime,
        durationMin: l.durationMin,
        price: l.price,
        status: l.status,
        score: l.score,
        billingStatus: l.billingStatus,
      })),
    homeworks: student.homeworks,
    topics,
    focusTopicId: focusTopic?.id ?? null,
    forgettingCurve,
    paymentCart: Array.from(cartByTutor.values()),
    paymentSummary: {
      totalPaid,
      totalReported,
      totalUnpaid,
      totalPending: totalReported + totalUnpaid,
      recentPayments: student.payments.map((p) => ({
        id: p.id,
        tutorName: p.tutor.user.fullName,
        amount: p.amount,
        lessonsCount: p.lessonsCount,
        status: p.status,
        comment: p.comment,
        paidAt: p.paidAt,
        lessons: p.lessons,
      })),
    },
  });
});

analyticsRouter.patch('/homeworks/:id/submit', requireAuth, requireRole('STUDENT'), async (req: AuthedRequest, res) => {
  const hw = await prisma.homework.findUnique({ where: { id: String(req.params.id) } });
  if (!hw) {
    res.status(404).json({ error: 'Домашнее задание не найдено' });
    return;
  }
  if (!req.user?.studentProfileId || hw.studentId !== req.user.studentProfileId) {
    res.status(403).json({ error: 'Нельзя сдать чужое домашнее задание' });
    return;
  }

  const schema = z.object({ submissionNote: z.string().max(600).optional() });
  const parsed = schema.safeParse(req.body ?? {});
  const updated = await prisma.homework.update({
    where: { id: hw.id },
    data: {
      status: 'SUBMITTED',
      ...(parsed.success && parsed.data.submissionNote ? { submissionNote: parsed.data.submissionNote.trim() } : {}),
    },
  });
  res.json(updated);
});

analyticsRouter.patch('/homeworks/:id/grade', requireAuth, requireRole('TUTOR'), async (req: AuthedRequest, res) => {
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

  const tutorId = req.user?.tutorProfileId;
  if (!tutorId || !(await tutorHasStudentAccess(tutorId, hw.studentId))) {
    res.status(403).json({ error: 'Нет прав на проверку ДЗ этого ученика' });
    return;
  }

  const updated = await prisma.homework.update({
    where: { id: hw.id },
    data: { status: 'GRADED', grade: parsed.data.grade },
  });

  await upsertStudentTopicReview({
    studentId: hw.studentId,
    subject: hw.lesson?.subject ?? 'Математика',
    topicTitle: hw.lesson?.topicTitle ?? hw.title,
    scorePercent: parsed.data.grade,
  });

  res.json(updated);
});
