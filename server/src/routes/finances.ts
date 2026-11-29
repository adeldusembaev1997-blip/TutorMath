import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, type AuthedRequest } from '../middleware/auth.js';

export const financesRouter = Router();

financesRouter.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const tutorId = req.user?.tutorProfileId;
  const where = tutorId ? { tutorId } : undefined;

  const [payments, completedLessons] = await Promise.all([
    prisma.payment.findMany({
      where,
      include: { student: { include: { user: { select: { fullName: true } } } } },
      orderBy: { paidAt: 'desc' },
    }),
    prisma.lesson.findMany({
      where: { ...(where ?? {}), status: 'COMPLETED' },
      select: { price: true, durationMin: true },
    }),
  ]);

  const totalPaid = payments
    .filter((p) => p.status === 'PAID')
    .reduce((acc, p) => acc + p.amount, 0);
  const totalPending = payments
    .filter((p) => p.status === 'PENDING')
    .reduce((acc, p) => acc + p.amount, 0);

  const totalHours = completedLessons.reduce((acc, l) => acc + l.durationMin / 60, 0);
  const totalLessonRevenue = completedLessons.reduce((acc, l) => acc + l.price, 0);
  const effectiveHourlyRate = totalHours > 0 ? Math.round(totalLessonRevenue / totalHours) : 0;

  res.json({
    summary: {
      totalPaid,
      totalPending,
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
      paidAt: p.paidAt,
    })),
  });
});

financesRouter.post('/', requireAuth, async (req: AuthedRequest, res) => {
  const schema = z.object({
    studentId: z.string().min(1),
    amount: z.number().int().positive(),
    lessonsCount: z.number().int().positive().default(1),
    status: z.enum(['PAID', 'PENDING']).default('PAID'),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректные данные платежа' });
    return;
  }

  const tutorId = req.user?.tutorProfileId;
  if (!tutorId) {
    res.status(403).json({ error: 'Доступно только репетитору' });
    return;
  }

  const payment = await prisma.payment.create({
    data: {
      tutorId,
      studentId: parsed.data.studentId,
      amount: parsed.data.amount,
      lessonsCount: parsed.data.lessonsCount,
      status: parsed.data.status,
    },
  });

  res.status(201).json(payment);
});

financesRouter.patch('/:id/mark-paid', requireAuth, async (req, res) => {
  const updated = await prisma.payment.update({
    where: { id: String(req.params.id) },
    data: { status: 'PAID', paidAt: new Date() },
  });
  res.json(updated);
});
