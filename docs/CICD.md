# Настройка CI/CD (GitHub Actions + GHCR + Render + Vercel)

Конвейер автоматизации описан в [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) и включает две части:

## 1. Continuous Integration (CI — запускается при каждом `push` и `pull_request` в `main`)
1. **`backend-check`**: установка зависимостей, `prisma generate`, проверка типов `tsc --noEmit`, запуск unit-тестов математического ядра (`vitest`), сборка `tsc`.
2. **`frontend-check`**: установка зависимостей, `oxlint`, проверка типов `tsc -b` и production-сборка `vite build`.
3. **`docker-e2e`**: сборка образов `server` и `client`, запуск стека через `docker compose`, автоматический прогон smoke- и RBAC-тестов (`/api/health`, `/api/auth/demo`, корзина СБП, слоты расписания, защита `403` на чужом дашборде) и проверка сохранения данных SQLite после перезапуска контейнера.

## 2. Continuous Deployment (CD — запускается при `push` в ветку `main`)
1. **`publish-ghcr`**: автоматически собирает и публикует готовые Docker-образы `server` и `client` в **GitHub Container Registry** (`ghcr.io/<username>/tutor-crm-server:latest` и `...-client:latest`), используя встроенный `GITHUB_TOKEN`.
2. **`deploy-production`**:
   * При наличии секрета `RENDER_DEPLOY_HOOK_URL` запускает обновление бэкенда на **Render** (по конфигу [`render.yaml`](../render.yaml)) и проверяет `BACKEND_HEALTH_URL`.
   * При наличии секретов `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` и `VITE_API_URL` собирает клиент и публикует на **Vercel** (по конфигу [`client/vercel.json`](../client/vercel.json)).

---

## Как подключить свой GitHub и деплой (3–5 минут)

1. Создайте пустой репозиторий на GitHub и привяжите его локально:
   ```bash
   git remote add origin https://github.com/<ВАШ_ЛОГИН>/tutor-crm.git
   git push -u origin main
   ```
   Сразу после `git push` во вкладке **Actions** на GitHub автоматически пройдут все CI-проверки и публикация Docker-образов в `Packages` (GHCR).
2. *(Опционально для публичного URL в интернете)*:
   * На **Render.com**: создайте `Web Service` (или `Blueprint` по `render.yaml`), скопируйте **Deploy Hook URL** и добавьте его в `GitHub → Settings → Secrets and variables → Actions` как секрет `RENDER_DEPLOY_HOOK_URL` (и URL вида `https://<app>.onrender.com/api/health` в `BACKEND_HEALTH_URL`).
   * На **Vercel.com**: импортируйте папку `client`, задайте `VITE_API_URL=https://<app>.onrender.com/api`, и добавьте в GitHub Actions секреты `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `VITE_API_URL`.
