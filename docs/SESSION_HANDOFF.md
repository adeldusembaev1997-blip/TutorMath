# Handoff-документ проекта TutorMath CRM

Этот документ содержит актуальный контекст проекта, принятые решения и текущий статус.

---

## 1. Контекст и цель проекта
- **Путь к проекту:** `C:\Users\User\.gemini\antigravity\scratch\tutor-crm`
- **Тема:** Веб-приложение для управления деятельностью репетитора и личного кабинета ученика (курсовая работа по РПИ на оценку **«5»** + основа для будущей дипломной работы).
- **Утверждённые решения:**
  - **Роли:** 2 роли — Репетитор (`TUTOR`) и Ученик (`STUDENT`), плюс публичный каталог и запись (`/tutors`, `/tutors/:id`).
  - **Авторизация:** JWT (`bcryptjs` + `jsonwebtoken`) + быстрый демо-вход на `/auth`, `/` и в `AuthPromptCard`.
  - **Математика (сокращено до 2 самых понятных моделей):**
    1. Прогноз выручки (линейная регрессия МНК + экспоненциальное сглаживание EMA) и симулятор «Что-если» на `/tutor/dashboard`.
    2. Кривая забывания Эббингауза $R(\Delta t) = e^{-\Delta t / S_k}$ на `/tutor/students/:id` и `/student/cabinet`.
  - **Упрощённый состав экранов:** 9 основных маршрутов (`/`, `/tutors`, `/tutors/:id`, `/auth`, `/tutor/dashboard`, `/tutor/schedule`, `/tutor/students`, `/tutor/students/:id`, `/student/cabinet`) + `404` (`*`). Раздел `/tutor/finances` и лишние настройки весов слотов убраны из UI.
  - **Дизайн:** тёплая бумажная основа `#FBF9F5` с лёгкой координатной сеткой и фоновыми геометрическими фигурами (`BackgroundGeoLayer`), шрифты `Unbounded`, `Onest`, `JetBrains Mono`, полноценная главная с преимуществами и карточками преподавателей, футер в `Layout`.

---

## 2. Стек и структура проекта

```text
tutor-crm/
├── client/                  # React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + Recharts
│   ├── src/
│   │   ├── components/      # Layout.tsx, GeoShapes.tsx, StateFeedback.tsx, AuthPromptCard.tsx
│   │   ├── hooks/           # authContext.ts, useAuth.tsx, useAsync.ts, useDebouncedValue.ts, useRenderCounter.ts
│   │   ├── pages/           # 9 страниц + NotFoundPage.tsx (подключены через React.lazy)
│   │   ├── services/        # api.ts (типизированный клиент REST API)
│   │   └── utils/           # format.ts
│   ├── Dockerfile & nginx.conf
│   └── vercel.json
├── server/                  # Node.js + Express 5 + TypeScript + Prisma 6 + SQLite
│   ├── prisma/
│   │   ├── schema.prisma    # User, TutorProfile, StudentProfile, Lesson, TopicMastery, Homework, Payment
│   │   └── seed.ts          # 2 репетитора, 3 ученика, 10 недель истории уроков, темы Эббингауза, ДЗ
│   └── src/
│       ├── lib/             # prisma.ts, subjects.ts
│       ├── math/            # revenueForecast.ts, slotScoring.ts, forgettingCurve.ts, math.test.ts
│       ├── middleware/      # auth.ts (JWT + role guard)
│       ├── routes/          # auth.ts, tutors.ts, students.ts, lessons.ts, finances.ts, analytics.ts
│       └── index.ts
├── docs/
│   ├── TZ.md                # Полное ТЗ (цели, ЦА, User Stories, мат. формулы, карта маршрутов)
│   ├── METRICS.md           # Замеры бандла и Lighthouse по 4 этапам
│   ├── prototype.html       # 5 экранов для импорта в Figma
│   └── SESSION_HANDOFF.md   # Этот файл
├── .github/workflows/ci.yml # Lint, typecheck, Vitest, Vite build, Docker build, Vercel/Render deploy
├── docker-compose.yml       # server (SQLite volume) + client
└── render.yaml              # Конфиг Render для бэкенда с SQLite
```

---

## 3. Текущий статус (что готово и что осталось для сдачи)
- **Локальная БД и серверы:** SQLite (`server/prisma/dev.db`) с сидами; `server` (`4000`) и `client` (`5173`) + Docker Compose (`8080`).
- **Демо-аккаунты:**
  - Репетитор: `tutor@tutormath.ru` / `demo1234`
  - Ученик: `student@tutormath.ru` / `demo1234`
- **Проверки:**
  - `server`: `npm run lint`, `npm run build`, `npm test` (`8/8` тестов пройдены).
  - `client`: `npm run lint`, `npm run build` (`295.59 kB` / `93.43 kB` gzip), Lighthouse Performance `99` (`FCP 0.8 s`, `LCP 0.8 s`).
- **Осталось сделать с внешней учёткой:**
  1. Импортировать [`docs/prototype.html`](./prototype.html) в Figma (плагин `html.to.design`) и вставить публичную ссылку в [`docs/TZ.md`](./TZ.md).
  2. Подключить удалённый репозиторий GitHub (`git remote add origin ... && git push -u origin main`) для прогона CI/CD и деплоя на Vercel + Render.
