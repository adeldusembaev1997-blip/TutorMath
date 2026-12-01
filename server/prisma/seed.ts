import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // The demo launcher must never replace a database the user has already used.
  if (process.argv.includes('--if-empty')) {
    const counts = await Promise.all([
      prisma.user.count(),
      prisma.tutorProfile.count(),
      prisma.studentProfile.count(),
      prisma.lesson.count(),
      prisma.topicMastery.count(),
      prisma.homework.count(),
      prisma.payment.count(),
    ]);
    if (counts.some((count) => count > 0)) {
      console.log('Database is not empty; existing data has been kept.');
      return;
    }
  }

  await prisma.homework.deleteMany();
  await prisma.topicMastery.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.lesson.deleteMany();
  await prisma.studentProfile.deleteMany();
  await prisma.tutorProfile.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash('demo1234', 10);

  const tutorUser1 = await prisma.user.create({
    data: {
      email: 'tutor@tutormath.ru',
      passwordHash,
      fullName: 'Александр Смирнов',
      role: 'TUTOR',
    },
  });

  const tutor1 = await prisma.tutorProfile.create({
    data: {
      userId: tutorUser1.id,
      bio: 'Эксперт профильного ЕГЭ по математике и информатике. Строю учебную траекторию по математической кривой запоминания Эббингауза.',
      experienceYears: 6,
      subjects: JSON.stringify(['Математика (ЕГЭ)', 'Информатика', 'Алгебра']),
      hourlyRate: 2200,
      workStartHour: 10,
      workEndHour: 20,
      maxDailyLessons: 6,
      emaAlpha: 0.4,
      rating: 4.95,
    },
  });

  const tutorUser2 = await prisma.user.create({
    data: {
      email: 'volkova@tutormath.ru',
      passwordHash,
      fullName: 'Екатерина Волкова',
      role: 'TUTOR',
    },
  });

  await prisma.tutorProfile.create({
    data: {
      userId: tutorUser2.id,
      bio: 'Преподаватель высшей математики и олимпиадной физики. Подготовка студентов 1–2 курсов и поступающих в технические вузы.',
      experienceYears: 4,
      subjects: JSON.stringify(['Физика', 'Матанализ', 'Линейная алгебра']),
      hourlyRate: 1900,
      workStartHour: 11,
      workEndHour: 21,
      maxDailyLessons: 5,
      emaAlpha: 0.35,
      rating: 4.88,
    },
  });

  const studentConfigs = [
    {
      email: 'student@tutormath.ru',
      fullName: 'Дмитрий Кузнецов',
      grade: '11 класс',
      goal: 'ЕГЭ Профиль 85+',
      threshold: 0.7,
      topics: [
        { topicName: 'Логарифмические неравенства', subject: 'Математика (ЕГЭ)', stabilityDays: 3.5, daysAgo: 4.2, score: 78 },
        { topicName: 'Параметры (задание 18)', subject: 'Математика (ЕГЭ)', stabilityDays: 2.8, daysAgo: 2.1, score: 72 },
        { topicName: 'Производная и исследование функций', subject: 'Математика (ЕГЭ)', stabilityDays: 9.0, daysAgo: 1.5, score: 91 },
        { topicName: 'Стереометрия: углы и расстояния', subject: 'Математика (ЕГЭ)', stabilityDays: 4.5, daysAgo: 3.0, score: 80 },
      ],
    },
    {
      email: 'alina@tutormath.ru',
      fullName: 'Алина Морозова',
      grade: '10 класс',
      goal: 'Перечневые олимпиады',
      threshold: 0.75,
      topics: [
        { topicName: 'Теория чисел и сравнения', subject: 'Математика (ЕГЭ)', stabilityDays: 6.0, daysAgo: 3.5, score: 86 },
        { topicName: 'Динамическое программирование', subject: 'Информатика', stabilityDays: 4.0, daysAgo: 2.5, score: 84 },
        { topicName: 'Комбинаторика и графы', subject: 'Информатика', stabilityDays: 10.0, daysAgo: 1.0, score: 94 },
      ],
    },
    {
      email: 'ivan@tutormath.ru',
      fullName: 'Иван Соколов',
      grade: '9 класс',
      goal: 'ОГЭ на 5 и поступление в физмат',
      threshold: 0.7,
      topics: [
        { topicName: 'Квадратичная функция и графики', subject: 'Алгебра', stabilityDays: 5.0, daysAgo: 2.8, score: 75 },
        { topicName: 'Теорема Виета и уравнения', subject: 'Алгебра', stabilityDays: 7.5, daysAgo: 1.2, score: 88 },
      ],
    },
  ];

  const createdStudents: { id: string; fullName: string }[] = [];
  const now = new Date();

  for (const cfg of studentConfigs) {
    const user = await prisma.user.create({
      data: {
        email: cfg.email,
        passwordHash,
        fullName: cfg.fullName,
        role: 'STUDENT',
      },
    });
    const sp = await prisma.studentProfile.create({
      data: {
        userId: user.id,
        tutorId: tutor1.id,
        grade: cfg.grade,
        goal: cfg.goal,
        retentionThreshold: cfg.threshold,
      },
    });
    createdStudents.push({ id: sp.id, fullName: cfg.fullName });

    for (const t of cfg.topics) {
      await prisma.topicMastery.create({
        data: {
          studentId: sp.id,
          subject: t.subject,
          topicName: t.topicName,
          stabilityDays: t.stabilityDays,
          lastReviewedAt: new Date(now.getTime() - t.daysAgo * 24 * 60 * 60 * 1000),
          masteryScore: t.score,
        },
      });
    }
  }

  // Create 10 weeks of historical completed lessons with realistic growth trend for OLS + EMA
  const weeklyCounts = [3, 4, 4, 5, 5, 6, 6, 7, 7, 8];
  const sampleTopics = [
    'Логарифмические неравенства',
    'Производная функции',
    'Параметры',
    'Стереометрия',
    'Динамическое программирование',
    'Теория чисел',
  ];

  let lastLessonId = '';
  for (let w = 0; w < weeklyCounts.length; w++) {
    const weeksBack = weeklyCounts.length - w;
    const lessonsInWeek = weeklyCounts[w];
    for (let j = 0; j < lessonsInWeek; j++) {
      const lessonDate = new Date(now.getTime() - (weeksBack * 7 - j) * 24 * 60 * 60 * 1000);
      lessonDate.setUTCHours(14 + (j % 5), 0, 0, 0);
      const st = createdStudents[(w + j) % createdStudents.length];
      const lesson = await prisma.lesson.create({
        data: {
          tutorId: tutor1.id,
          studentId: st.id,
          subject: j % 3 === 0 ? 'Информатика' : 'Математика (ЕГЭ)',
          topicTitle: sampleTopics[(w + j) % sampleTopics.length],
          startTime: lessonDate,
          durationMin: 60,
          price: tutor1.hourlyRate,
          status: 'COMPLETED',
          score: 72 + ((w * 3 + j * 4) % 25),
          notes: 'Разбор типовых задач и проверка домашнего задания',
        },
      });
      if (st.id === createdStudents[0].id) {
        lastLessonId = lesson.id;
      }
    }
  }

  // Upcoming lessons for today & next 3 days (creates realistic booked slots with gaps for scoring demo)
  const todayStr = now.toISOString().slice(0, 10);
  const tomorrowDate = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const upcomingSlots = [
    { date: todayStr, hour: 14, studentIdx: 0, topic: 'Повторение: Логарифмические неравенства' },
    { date: todayStr, hour: 16, studentIdx: 1, topic: 'Графы и кратчайшие пути' },
    { date: tomorrowDate, hour: 15, studentIdx: 0, topic: 'Задачи с параметром' },
    { date: tomorrowDate, hour: 18, studentIdx: 2, topic: 'Квадратичная функция' },
  ];

  for (const slot of upcomingSlots) {
    await prisma.lesson.create({
      data: {
        tutorId: tutor1.id,
        studentId: createdStudents[slot.studentIdx].id,
        subject: 'Математика (ЕГЭ)',
        topicTitle: slot.topic,
        startTime: new Date(`${slot.date}T${String(slot.hour).padStart(2, '0')}:00:00.000Z`),
        durationMin: 60,
        price: tutor1.hourlyRate,
        status: 'SCHEDULED',
      },
    });
  }

  // Homeworks for demo student
  if (lastLessonId) {
    await prisma.homework.createMany({
      data: [
        {
          lessonId: lastLessonId,
          studentId: createdStudents[0].id,
          title: 'Вариант №14: Логарифмы и метод рационализации',
          description: 'Решить задачи 1–8 из подборки, оформить ОДЗ.',
          status: 'ASSIGNED',
          dueDate: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000),
        },
        {
          lessonId: lastLessonId,
          studentId: createdStudents[0].id,
          title: 'Тренировка: Графический метод с параметром',
          description: 'Построить семейства прямых и окружностей для 5 задач.',
          status: 'GRADED',
          grade: 86,
          dueDate: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000),
        },
      ],
    });
  }

  // Payments
  await prisma.payment.createMany({
    data: [
      {
        tutorId: tutor1.id,
        studentId: createdStudents[0].id,
        amount: 17600,
        lessonsCount: 8,
        status: 'PAID',
        paidAt: new Date(now.getTime() - 12 * 24 * 60 * 60 * 1000),
      },
      {
        tutorId: tutor1.id,
        studentId: createdStudents[1].id,
        amount: 8800,
        lessonsCount: 4,
        status: 'PAID',
        paidAt: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000),
      },
      {
        tutorId: tutor1.id,
        studentId: createdStudents[2].id,
        amount: 4400,
        lessonsCount: 2,
        status: 'PENDING',
        paidAt: now,
      },
    ],
  });

  console.log('Seed completed: 2 tutors, 3 students, 10 weeks history, upcoming lessons & Ebbinghaus topics.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
