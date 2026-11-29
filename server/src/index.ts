import cors from 'cors';
import 'dotenv/config';
import express from 'express';
import { analyticsRouter } from './routes/analytics.js';
import { authRouter } from './routes/auth.js';
import { financesRouter } from './routes/finances.js';
import { lessonsRouter } from './routes/lessons.js';
import { studentsRouter } from './routes/students.js';
import { tutorsRouter } from './routes/tutors.js';

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'tutor-crm-api', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRouter);
app.use('/api/tutors', tutorsRouter);
app.use('/api/students', studentsRouter);
app.use('/api/lessons', lessonsRouter);
app.use('/api/finances', financesRouter);
app.use('/api/analytics', analyticsRouter);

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
