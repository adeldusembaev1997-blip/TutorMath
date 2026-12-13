import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { DEFAULT_WEEKLY_SCHEDULE } from '../lib/schedule.js';
import { serializeSubjects } from '../lib/subjects.js';
import { requireAuth, signToken, type AuthedRequest } from '../middleware/auth.js';

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  fullName: z.string().min(2),
  role: z.enum(['TUTOR', 'STUDENT']),
  bio: z.string().max(600).optional(),
  experienceYears: z.number().int().min(0).max(60).optional(),
  subjects: z.array(z.string()).optional(),
  hourlyRate: z.number().int().positive().optional(),
  paymentPhone: z.string().max(60).optional(),
  paymentBank: z.string().max(60).optional(),
  tutorId: z.string().optional(),
  grade: z.string().optional(),
  goal: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

async function buildAuthResponse(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { tutorProfile: true, studentProfile: true },
  });
  if (!user) return null;

  const token = signToken({
    userId: user.id,
    email: user.email,
    role: user.role,
    tutorProfileId: user.tutorProfile?.id,
    studentProfileId: user.studentProfile?.id,
  });

  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      tutorProfileId: user.tutorProfile?.id ?? null,
      studentProfileId: user.studentProfile?.id ?? null,
    },
  };
}

authRouter.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректные данные регистрации', details: parsed.error.flatten() });
    return;
  }

  const { email, password, fullName, role, bio, experienceYears, subjects, hourlyRate, paymentPhone, paymentBank, tutorId, grade, goal } = parsed.data;
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ error: 'Пользователь с таким email уже существует' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const created = await prisma.user.create({
    data: {
      email,
      passwordHash,
      fullName,
      role,
    },
  });

  if (role === 'TUTOR') {
    await prisma.tutorProfile.create({
      data: {
        userId: created.id,
        bio: bio?.trim() || 'Преподаватель-репетитор. Индивидуальные занятия и подготовка к экзаменам.',
        experienceYears: experienceYears ?? 0,
        subjects: serializeSubjects(subjects),
        hourlyRate: hourlyRate ?? 2000,
        paymentPhone: paymentPhone?.trim() || '+7 999 000-00-00',
        paymentBank: paymentBank?.trim() || 'Т-Банк / СБП',
        weeklyScheduleJson: JSON.stringify(DEFAULT_WEEKLY_SCHEDULE),
        blockedSlotsJson: JSON.stringify([]),
      },
    });
  } else {
    let resolvedTutorId: string | null = null;
    if (tutorId) {
      const target = await prisma.tutorProfile.findUnique({ where: { id: tutorId } });
      if (target) resolvedTutorId = target.id;
    }
    await prisma.studentProfile.create({
      data: {
        userId: created.id,
        tutorId: resolvedTutorId,
        grade: grade ?? '11 класс',
        goal: goal ?? 'Повышение успеваемости',
      },
    });
  }

  const response = await buildAuthResponse(created.id);
  res.status(201).json(response);
});

// Вход по email и паролю (пароль проверяем через bcrypt)
authRouter.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Введите корректный email и пароль' });
    return;
  }

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (!user) {
    res.status(401).json({ error: 'Неверный email или пароль' });
    return;
  }

  const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Неверный email или пароль' });
    return;
  }

  const response = await buildAuthResponse(user.id);
  res.json(response);
});

// Быстрый демо-вход в один клик (для показа: сразу логинит под готовым репетитором или учеником)
authRouter.post('/demo', async (req, res) => {
  const roleSchema = z.object({ role: z.enum(['TUTOR', 'STUDENT']) });
  const parsed = roleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Укажите роль TUTOR или STUDENT' });
    return;
  }

  const email = parsed.data.role === 'TUTOR' ? 'tutor@tutormath.ru' : 'student@tutormath.ru';
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    res.status(404).json({ error: 'Демо-аккаунт не найден. Выполните сидирование БД.' });
    return;
  }

  const response = await buildAuthResponse(user.id);
  res.json(response);
});

authRouter.get('/me', requireAuth, async (req: AuthedRequest, res) => {
  const response = await buildAuthResponse(req.user!.userId);
  if (!response) {
    res.status(404).json({ error: 'Пользователь не найден' });
    return;
  }
  res.json(response.user);
});
