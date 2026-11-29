# TutorMath CRM — Веб-приложение для управления деятельностью репетитора

Полнофункциональная Fullstack-система (React + TypeScript + Node.js/Express + Prisma + PostgreSQL) для управления работой частного репетитора и личного кабинета ученика с тремя прикладными математическими моделями.

## Математический аппарат
1. **Прогнозирование выручки (МНК + EMA)** (`server/src/math/revenueForecast.ts`): линейная регрессия (оценка тренда и $R^2$), экспоненциальное сглаживание ($E_t = \alpha y_t + (1-\alpha)E_{t-1}$) и интерактивный симулятор «Что-если».
2. **Многокритериальный скоринг слотов расписания** (`server/src/math/slotScoring.ts`): оценка свободных часов функцией полезности $S(t)$ с настраиваемыми весами компактности, пиковых часов и штрафов за «окна»/перегрузку.
3. **Кривая забывания Эббингауза** (`server/src/math/forgettingCurve.ts`): расчёт остаточных знаний $R(\Delta t) = e^{-\Delta t / S_k}$ и автоматические сигналы на повторение тем.

## Быстрый старт (локально)

### 1. База данных и бэкенд
```bash
cd server
cp .env.example .env
npm install
npx prisma generate
npx prisma db push
npm run prisma:seed
npm run dev
```

### 2. Фронтенд
```bash
cd client
npm install
npm run dev
```
Фронтенд будет доступен на `http://localhost:5173`, API на `http://localhost:4000`.

### Демо-доступы
На странице `/auth` доступны кнопки **«Демо-вход в 1 клик»**:
- Репетитор: `tutor@tutormath.ru` / `demo1234`
- Ученик: `student@tutormath.ru` / `demo1234`

## Запуск через Docker
```bash
docker compose up --build
```
- Frontend: `http://localhost:8080`
- Backend API: `http://localhost:4000`
- PostgreSQL: `localhost:5432`

## Документация и отчётность
- Техническое задание: `docs/TZ.md`
- Метрики производительности (бандл, FCP/LCP Lighthouse, ре-рендеры): `docs/METRICS.md`
- Интерактивный прототип для импорта в Figma: `docs/prototype.html`
