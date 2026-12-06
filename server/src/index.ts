import cors from 'cors';
import 'dotenv/config';
import express from 'express';
import { analyticsRouter } from './routes/analytics.js';
import { authRouter } from './routes/auth.js';
import { financesRouter } from './routes/finances.js';
import { lessonsRouter } from './routes/lessons.js';
import { studentsRouter } from './routes/students.js';
import { tutorsRouter } from './routes/tutors.js';

// Главный файл бэкенда — отсюда запускается весь API-сервер
const app = express();
const PORT = Number(process.env.PORT) || 4000;

// Разрешаем запросы с фронтенда и учим сервер читать JSON из req.body
app.use(cors());
app.use(express.json());

// Проверка что сервер вообще живой (использует Docker и для быстрого теста)
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'tutor-crm-api', timestamp: new Date().toISOString() });
});

// Подключаем ветки API по темам (роутеры)
app.use('/api/auth', authRouter);       // вход, регистрация, демо-кнопки
app.use('/api/tutors', tutorsRouter);   // каталог, настройки графика, слоты, запись
app.use('/api/students', studentsRouter); // список учеников, ДЗ, повторение тем
app.use('/api/lessons', lessonsRouter); // уроки: создать, одобрить, завершить
app.use('/api/finances', financesRouter); // корзина СБП, переводы и подтверждение денег
app.use('/api/analytics', analyticsRouter); // дашборд с графиком МНК/EMA и кабинет ученика

app.use((_req, res) => {
  res.status(404).json({ error: 'API маршрут не найден' });
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

app.listen(PORT, () => {
  console.log(`TutorMath CRM API listening on http://localhost:${PORT}`);
});
