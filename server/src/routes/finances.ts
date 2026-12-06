import { Router } from 'express';
import { z } from 'zod';
import { tutorHasStudentAccess } from '../lib/access.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireRole, type AuthedRequest } from '../middleware/auth.js';

export const financesRouter = Router();

// 1) Ученик нажал «Перевод отправлен» в своей корзине по выбранным галочками урокам
financesRouter.post('/cart/pay', requireAuth, requireRole('STUDENT'), async (req: AuthedRequest, res) => {
  const studentId = req.user?.studentProfileId;
  if (!studentId) {
    res.status(403).json({ error: 'Профиль ученика не найден' });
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

  // Убираем случайные дубли ID и проверяем, что все уроки реально принадлежат этому ученику и ещё не оплачены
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

  // Сумму считаем строго на сервере по ценам из базы (чтобы с фронта нельзя было подменить 2000 на 1 рубль)
  const amount = lessons.reduce((sum, l) => sum + l.price, 0);
  if (amount <= 0) {
    res.status(400).json({ error: 'Выбранные уроки не требуют оплаты' });
    return;
  }

  // Делаем всё в одной транзакции: создаём запись платежа REPORTED и привязываем к ней уроки
  const payment = await prisma.$transaction(async (tx) => {
    const created = await tx.payment.create({
      data: {
        tutorId: tutor.id,
        studentId,
        amount,
        lessonsCount: lessons.length,
        status: 'REPORTED',
        comment: parsed.data.comment?.trim() || null,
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

// Tutor manually marks specific unpaid lessons of their student as PAID
financesRouter.post('/manual-pay', requireAuth, requireRole('TUTOR'), async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  if (!tutorId) {
    res.status(403).json({ error: 'Профиль репетитора не найден' });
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

  if (!(await tutorHasStudentAccess(tutorId, parsed.data.studentId))) {
    res.status(403).json({ error: 'Ученик не относится к этому репетитору' });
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

// 2) Репетитор подтвердил перевод («Пришли») — платёж и уроки становятся PAID и идут в выручку
financesRouter.patch('/:id/confirm', requireAuth, requireRole('TUTOR'), async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  const payment = await prisma.payment.findUnique({ where: { id: String(req.params.id) } });
  if (!payment || !tutorId || payment.tutorId !== tutorId) {
    res.status(404).json({ error: 'Платёж не найден' });
    return;
  }
  if (payment.status !== 'REPORTED' && payment.status !== 'PENDING') {
    res.status(409).json({ error: 'Этот платёж уже обработан' });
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

// 3) Репетитор нажал «Не пришли» — платёж отклоняем, а уроки возвращаем обратно в корзину ученика (UNPAID)
financesRouter.patch('/:id/reject', requireAuth, requireRole('TUTOR'), async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  const schema = z.object({ comment: z.string().max(300).optional() });
  const parsed = schema.safeParse(req.body ?? {});

  const payment = await prisma.payment.findUnique({ where: { id: String(req.params.id) } });
  if (!payment || !tutorId || payment.tutorId !== tutorId) {
    res.status(404).json({ error: 'Платёж не найден' });
    return;
  }
  if (payment.status !== 'REPORTED' && payment.status !== 'PENDING') {
    res.status(409).json({ error: 'Можно отклонить только ожидающий проверки платёж' });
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
