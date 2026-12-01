import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const financesRouter = Router();

financesRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  const studentId = req.user?.studentProfileId;
  const where = tutorId ? { tutorId } : studentId ? { studentId } : undefined;

  const [payments, completedLessons] = await Promise.all([
    prisma.payment.findMany({
      where,
      include: {
        student: { include: { user: { select: { fullName: true } } } },
        lessons: {
          select: { id: true, topicTitle: true, subject: true, startTime: true, durationMin: true, price: true },
          orderBy: { startTime: 'asc' },
        },
      },
      orderBy: { paidAt: 'desc' },
    }),
    prisma.lesson.findMany({
      where: { ...(where ?? {}), status: 'COMPLETED' },
      select: { price: true, durationMin: true, billingStatus: true },
    }),
  ]);

  const totalPaid = payments
    .filter((p) => p.status === 'PAID')
    .reduce((acc, p) => acc + p.amount, 0);
  const totalReported = payments
    .filter((p) => p.status === 'REPORTED')
    .reduce((acc, p) => acc + p.amount, 0);
  const totalUnpaid = completedLessons
    .filter((l) => l.billingStatus === 'UNPAID')
    .reduce((acc, l) => acc + l.price, 0);

  const totalHours = completedLessons.reduce((acc, l) => acc + l.durationMin / 60, 0);
  const totalLessonRevenue = completedLessons.reduce((acc, l) => acc + l.price, 0);
  const effectiveHourlyRate = totalHours > 0 ? Math.round(totalLessonRevenue / totalHours) : 0;

  res.json({
    summary: {
      totalPaid,
      totalReported,
      totalUnpaid,
      totalPending: totalReported + totalUnpaid,
      effectiveHourlyRate,
      completedLessonsCount: completedLessons.length,
    },
    payments: payments.map((p) => ({
      id: p.id,
      studentId: p.studentId,
      studentName: p.student.user.fullName,
      amount: p.amount,
      lessonsCount: p.lessonsCount,
      status: p.status,
      comment: p.comment,
      phoneSnapshot: p.phoneSnapshot,
      bankSnapshot: p.bankSnapshot,
      paidAt: p.paidAt,
      lessons: p.lessons,
    })),
  });
});

// Student batch payment from their cart for a specific tutor
financesRouter.post('/cart/pay', requireAuth, async (req: AuthedRequest, res) => {
  const studentId = req.user?.studentProfileId;
  if (req.user?.role !== 'STUDENT' || !studentId) {
    res.status(403).json({ error: 'Оплату из корзины может отправить только ученик' });
    return;
  }

  const schema = z.object({
    tutorId: z.string().min(1),
    lessonIds: z.array(z.string().min(1)).min(1),
    comment: z.string().max(300).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Выберите хотя бы одно занятие для оплаты' });
    return;
  }

  const uniqueLessonIds = Array.from(new Set(parsed.data.lessonIds));

  const [tutor, lessons] = await Promise.all([
    prisma.tutorProfile.findUnique({ where: { id: parsed.data.tutorId } }),
    prisma.lesson.findMany({
      where: {
        id: { in: uniqueLessonIds },
        studentId,
        tutorId: parsed.data.tutorId,
        status: 'COMPLETED',
        billingStatus: 'UNPAID',
        paymentId: null,
      },
    }),
  ]);

  if (!tutor) {
    res.status(404).json({ error: 'Репетитор не найден' });
    return;
  }

  if (lessons.length !== uniqueLessonIds.length) {
    res.status(409).json({
      error: 'Некоторые выбранные уроки уже оплачены или недоступны для оплаты. Обновите страницу.',
    });
    return;
  }

  const amount = lessons.reduce((sum, l) => sum + l.price, 0);
  if (amount <= 0) {
    res.status(400).json({ error: 'Выбранные уроки не требуют оплаты' });
    return;
  }

  const payment = await prisma.$transaction(async (tx) => {
    const created = await tx.payment.create({
      data: {
        tutorId: tutor.id,
        studentId,
        amount,
        lessonsCount: lessons.length,
        status: 'REPORTED',
        comment: parsed.data.comment?.trim() || null,
        phoneSnapshot: tutor.paymentPhone,
        bankSnapshot: tutor.paymentBank,
        paidAt: new Date(),
      },
    });

    await tx.lesson.updateMany({
      where: { id: { in: uniqueLessonIds } },
      data: {
        billingStatus: 'PAYMENT_REPORTED',
        paymentId: created.id,
      },
    });

    return created;
  });

  res.status(201).json(payment);
});

// Tutor manually marks specific unpaid lessons of a student as PAID
financesRouter.post('/manual-pay', requireAuth, async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  if (req.user?.role !== 'TUTOR' || !tutorId) {
    res.status(403).json({ error: 'Доступно только репетитору' });
    return;
  }

  const schema = z.object({
    studentId: z.string().min(1),
    lessonIds: z.array(z.string().min(1)).min(1),
    comment: z.string().max(300).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Выберите занятия для отметки оплаты' });
    return;
  }

  const uniqueIds = Array.from(new Set(parsed.data.lessonIds));
  const lessons = await prisma.lesson.findMany({
    where: {
      id: { in: uniqueIds },
      tutorId,
      studentId: parsed.data.studentId,
      status: 'COMPLETED',
      billingStatus: 'UNPAID',
      paymentId: null,
    },
  });

  if (lessons.length === 0) {
    res.status(404).json({ error: 'Не найдены неоплаченные уроки для отметки' });
    return;
  }

  const amount = lessons.reduce((sum, l) => sum + l.price, 0);

  const payment = await prisma.$transaction(async (tx) => {
    const created = await tx.payment.create({
      data: {
        tutorId,
        studentId: parsed.data.studentId,
        amount,
        lessonsCount: lessons.length,
        status: 'PAID',
        comment: parsed.data.comment?.trim() || 'Оплата отмечена репетитором вручную',
        paidAt: new Date(),
      },
    });

    await tx.lesson.updateMany({
      where: { id: { in: lessons.map((l) => l.id) } },
      data: {
        billingStatus: 'PAID',
        paymentId: created.id,
      },
    });

    return created;
  });

  res.status(201).json(payment);
});

financesRouter.patch('/:id/confirm', requireAuth, async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  if (req.user?.role !== 'TUTOR' || !tutorId) {
    res.status(403).json({ error: 'Подтверждать оплату может только репетитор' });
    return;
  }

  const payment = await prisma.payment.findUnique({ where: { id: String(req.params.id) } });
  if (!payment || payment.tutorId !== tutorId) {
    res.status(404).json({ error: 'Платёж не найден' });
    return;
  }

  const updated = await prisma.$transaction(async (tx) => {
    const p = await tx.payment.update({
      where: { id: payment.id },
      data: { status: 'PAID', paidAt: new Date() },
    });

    await tx.lesson.updateMany({
      where: { paymentId: payment.id },
      data: { billingStatus: 'PAID' },
    });

    return p;
  });

  res.json(updated);
});

financesRouter.patch('/:id/reject', requireAuth, async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  if (req.user?.role !== 'TUTOR' || !tutorId) {
    res.status(403).json({ error: 'Отклонять отметку об оплате может только репетитор' });
    return;
  }

  const schema = z.object({ comment: z.string().max(300).optional() });
  const parsed = schema.safeParse(req.body ?? {});

  const payment = await prisma.payment.findUnique({ where: { id: String(req.params.id) } });
  if (!payment || payment.tutorId !== tutorId) {
    res.status(404).json({ error: 'Платёж не найден' });
    return;
  }

  const updated = await prisma.$transaction(async (tx) => {
    const p = await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: 'REJECTED',
        comment: parsed.success && parsed.data.comment ? parsed.data.comment : 'Перевод не подтверждён репетитором',
      },
    });

    await tx.lesson.updateMany({
      where: { paymentId: payment.id },
      data: { billingStatus: 'UNPAID', paymentId: null },
    });

    return p;
  });

  res.json(updated);
});

// Backwards-compatible alias
financesRouter.patch('/:id/mark-paid', requireAuth, async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  const payment = await prisma.payment.findUnique({ where: { id: String(req.params.id) } });
  if (!payment || (tutorId && payment.tutorId !== tutorId)) {
    res.status(404).json({ error: 'Платёж не найден' });
    return;
  }

  const updated = await prisma.$transaction(async (tx) => {
    const p = await tx.payment.update({
      where: { id: payment.id },
      data: { status: 'PAID', paidAt: new Date() },
    });
    await tx.lesson.updateMany({
      where: { paymentId: payment.id },
      data: { billingStatus: 'PAID' },
    });
    return p;
  });
  res.json(updated);
});
