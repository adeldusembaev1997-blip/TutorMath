"""Chapters 2, 3, Conclusion, and Bibliography (compact ~25-27p edition)."""
from docx.shared import Cm, Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
from coursework_docx_lib import (
    add_body_p,
    add_code_block,
    add_figure,
    add_gost_table,
    add_major_heading,
    add_sub_heading,
    set_run_font,
)


def write_ch2_ch3_and_tail(doc, track):
    # ==================== ГЛАВА 2 ====================
    add_major_heading(doc, 'ГЛАВА 2. ПРОЕКТИРОВАНИЕ И ПРОГРАММНАЯ РЕАЛИЗАЦИЯ', page_break=True)
    track('ГЛАВА 2. ПРОЕКТИРОВАНИЕ И ПРОГРАММНАЯ РЕАЛИЗАЦИЯ', 1, 'ch2')

    add_sub_heading(doc, '2.1. Клиент-серверная архитектура и схема базы данных')
    track('2.1. Клиент-серверная архитектура и схема базы данных', 2)

    add_body_p(
        doc,
        'Архитектура комплекса разделяет SPA-клиент и серверное ядро Express через REST API [4, 9]. В контуре '
        'Docker Compose статика клиента отдаётся веб-сервером Nginx на порту 8080 с обратным проксированием '
        '/api/* на внутренний порт 4000, что исключает CORS-ограничения; при облачном деплое на Vercel и Render '
        'клиент обращается к API через переменную окружения VITE_API_URL (рисунок 2.1).'
    )
    add_figure(doc, 'fig2_1_architecture.png', 'Рисунок 2.1 — Клиент-серверная архитектура и контур CI/CD TutorMath CRM')

    add_body_p(
        doc,
        'Реляционная схема в server/prisma/schema.prisma переведена с PostgreSQL на SQLite [5, 19]: массив '
        'предметов subjects, сетка рабочей недели weeklyScheduleJson и блокировки blockedSlotsJson хранятся '
        'в строковом JSON-формате с сериализацией в модулях subjects.ts и schedule.ts. Опциональный внешний '
        'ключ StudentProfile.tutorId позволяет ученику заниматься сразу у нескольких репетиторов, а '
        'необязательная связь Homework.lessonId (onDelete: SetNull) допускает выдачу самостоятельных заданий [5] '
        '(таблица 2.1).'
    )

    add_gost_table(
        doc,
        'Таблица 2.1 — Модели реляционной базы данных SQLite (schema.prisma)',
        ['Модель', 'Ключевые поля', 'Назначение и связи'],
        [
            ['User', 'id, email (unique), passwordHash, fullName, role', 'Базовая учётная запись (TUTOR / STUDENT) для JWT'],
            ['TutorProfile', 'userId, subjects, hourlyRate, weeklyScheduleJson, blockedSlotsJson, allowOffScheduleRequests, requestLeadHours, paymentPhone, paymentBank', 'Настройки сетки окон, ограничений заявок и реквизитов СБП'],
            ['StudentProfile', r'userId, tutorId?, grade, goal, retentionThreshold', r'Профиль ученика, цель обучения и порог памяти $R_{\min}$'],
            ['Lesson', 'tutorId, studentId, topicTitle, startTime, durationMin, price, status, isOffSchedule, requestExpiresAt, billingStatus, paymentId?, score', 'Центральная сущность занятия, заявки и биллинга'],
            ['TopicMastery', 'studentId, subject, topicName, stabilityDays, lastReviewedAt, masteryScore', 'Параметры кривой Эббингауза (уникально по паре ученик-тема)'],
            ['Homework', 'lessonId?, studentId, title, submissionNote?, status, grade, dueDate', 'Выдача заданий, текстовый ответ ученика и проверка'],
            ['Payment', 'tutorId, studentId, amount, lessonsCount, status, phoneSnapshot, bankSnapshot, paidAt', 'Пакетный чек СБП со снимком реквизитов в момент оплаты'],
        ],
        col_widths_cm=[2.5, 7.7, 6.3],
        font_size=9.5
    )

    add_sub_heading(doc, '2.2. Сквозной бизнес-процесс: заявки, внеплановые окна и корзина СБП')
    track('2.2. Сквозной бизнес-процесс: заявки, внеплановые окна и корзина СБП', 2)

    add_body_p(
        doc,
        'Взаимодействие ролей объединяет жизненные циклы согласования времени и пакетной оплаты (рисунок 2.2). '
        'При запросе свободных слотов GET /api/tutors/:id/slots функция expireOverdueRequests предварительно '
        'переводит просроченные заявки REQUESTED в статус EXPIRED. Затем из регулярного графика вычитаются '
        'разовые блокировки и пересекающиеся интервалы активных уроков (hasIntervalOverlap), а при '
        'allowOffScheduleRequests = true остальные часы с 08:00 до 22:00 доступны для внеплановых заявок.'
    )
    add_figure(doc, 'fig2_2_lesson_payment_flow.png', 'Рисунок 2.2 — Жизненный цикл урока: заявки, проведение и пакетная оплата СБП')

    add_body_p(
        doc,
        r'Все расчёты окон в schedule.ts нормализованы по МСК (UTC+3), что исключило сдвиги часов в разных '
        r'браузерах. При подаче заявки рассчитывается крайний срок ответа '
        r'$\mathrm{requestExpiresAt} = \min(\mathrm{now} + 24\text{ ч},\; \mathrm{startTime} - \mathrm{requestLeadHours})$ '
        r'и цена за 45, 60, 90 или 120 минут; при ручном создании урока преподаватель может скорректировать цену '
        r'вплоть до 0 ₽. После завершения урока (COMPLETED) с оценкой обновляется запись TopicMastery, а '
        r'оплачиваемое занятие переводится в UNPAID. Ученик отмечает произвольную пачку уроков в корзине '
        r'соответствующего репетитора, переводит сумму по СБП и отправляет отметку: внутри ACID-транзакции '
        r'Prisma создаётся Payment (REPORTED) со снимком телефона и банка, а при отклонении чека репетитором '
        r'уроки возвращаются в корзину (таблица 2.2).'
    )

    add_gost_table(
        doc,
        'Таблица 2.2 — Переходы статусов урока и биллинга',
        ['Статус', 'Допустимые переходы', 'Инициатор и бизнес-условие'],
        [
            ['REQUESTED', 'SCHEDULED, REJECTED, CANCELLED, EXPIRED', 'Одобряет/отклоняет TUTOR до дедлайна; отзывает STUDENT; автопросрочка'],
            ['SCHEDULED', 'COMPLETED, CANCELLED', 'Завершает с оценкой TUTOR; отменяет TUTOR или STUDENT (за 2+ ч)'],
            ['COMPLETED', 'Терминальное состояние', 'Повторная отмена блокируется (HTTP 409) для сохранности учёта'],
            ['UNPAID', 'PAYMENT_REPORTED, PAID', 'Пакетная оплата СБП (/cart/pay) или ручной зачёт (/manual-pay)'],
            ['PAYMENT_REPORTED', 'PAID, UNPAID', 'Подтверждение (/confirm) либо возврат уроков в корзину (/reject)'],
        ],
        col_widths_cm=[3.2, 4.4, 8.9],
        font_size=9.5
    )

    add_sub_heading(doc, '2.3. REST API, ролевая безопасность (RBAC) и оптимизация клиента')
    track('2.3. REST API, ролевая безопасность (RBAC) и оптимизация клиента', 2)

    add_body_p(
        doc,
        'Серверные маршруты разделены на шесть модулей: auth, tutors, students, lessons, finances и analytics '
        '[3, 9]. Внутренний аудит безопасности закрыл уязвимости контроля доступа (IDOR): из аналитических '
        'маршрутов удалена подстановка чужих профилей через .findFirst(), введён middleware requireRole (HTTP 403 '
        'при несоответствии роли), в access.ts добавлена проверка принадлежности ученика tutorHasStudentAccess, '
        'удалён неиспользуемый незащищённый маршрут PATCH /api/finances/:id/mark-paid, а при создании урока '
        'отсутствующий studentId отсекается кодом HTTP 404 (таблица 2.3).'
    )

    add_gost_table(
        doc,
        'Таблица 2.3 — Основные эндпоинты REST API TutorMath CRM',
        ['Метод и путь', 'Доступ', 'Назначение'],
        [
            ['POST /api/auth/register, /login, /demo', 'Публичный', 'Регистрация, вход по JWT, демо-переключатель'],
            ['GET /api/tutors, /:id, /:id/slots', 'Публичный', 'Каталог (без email), профиль, свободные и внеплановые окна'],
            ['GET/PATCH /api/tutors/me/settings', 'TUTOR', 'Настройка рабочей недели, блокировок, ставки, СБП-номера'],
            ['POST /api/tutors/:id/book; /lessons', 'STUDENT / TUTOR', 'Заявка ученика; ручное назначение и переходы статусов урока'],
            ['POST /finances/cart/pay; /manual-pay', 'STUDENT / TUTOR', 'Транзакционная пакетная оплата пачки уроков и сверка СБП'],
            ['GET /analytics/dashboard; /student-cabinet', 'TUTOR / STUDENT', 'Прогноз МНК+EMA, кривая Эббингауза, проверка ДЗ и корзина'],
        ],
        col_widths_cm=[5.6, 2.8, 8.1],
        font_size=9.5
    )

    add_body_p(
        doc,
        'На клиенте применена ленивая загрузка маршрутов (React.lazy + Suspense) и единый справочник статусов '
        'в utils/format.ts (LESSON_STATUS_META и BILLING_STATUS_META), обеспечивающий консистентные бейджи '
        'на всех экранах [2, 17]. Для корректной обратной связи предусмотрены выделенные UI-состояния '
        'загрузки, ошибки (StateFeedback), неавторизованного доступа (AuthPromptCard) и несовпадения роли '
        '(RoleMismatchCard). В хуке useAsync индикатор первичной загрузки отделён от фонового обновления '
        'isFetching с дебаунсом 160 мс (useDebouncedValue), благодаря чему ползунки симулятора «Что-если» не '
        'вызывают мерцания графиков; панель расписания вынесена в TutorScheduleSettingsPanel (устранён перезаписывающий '
        'ввод useEffect), а неиспользуемые шаблон-файлы удалены [18].'
    )

    add_sub_heading(doc, '2.4. Контейнеризация (Docker) и конвейер CI/CD')
    track('2.4. Контейнеризация (Docker) и конвейер CI/CD', 2)

    add_body_p(
        doc,
        'Многоэтапные Dockerfile собирают клиент (Node 22 → Nginx 1.27 Alpine) и сервер (Node 22 Alpine с '
        'Prisma Client), а docker-compose.yml монтирует том dbdata в /app/data для сохранения SQLite-базы '
        'tutor_crm.db [20]. Стартовый скрипт выполняет prisma db push --skip-generate и условный сидер '
        'seed.ts --if-empty. Для запуска в Windows добавлены обёртки START.bat, STOP.bat и START-LOCAL.bat '
        '(делегирующие сценариям PowerShell). Конвейер .github/workflows/ci.yml автоматизирует проверки '
        'backend-check, frontend-check, живой docker-e2e (проверка корзины СБП и RBAC 403), публикацию '
        'образов в GHCR и шаблоны деплоя на Render (render.yaml) и Vercel.'
    )

    # ==================== ГЛАВА 3 ====================
    add_major_heading(doc, 'ГЛАВА 3. ЭКСПЕРИМЕНТАЛЬНАЯ ПРОВЕРКА, ОПТИМИЗАЦИЯ И АНАЛИЗ РЕЗУЛЬТАТОВ', page_break=True)
    track('ГЛАВА 3. ЭКСПЕРИМЕНТАЛЬНАЯ ПРОВЕРКА, ОПТИМИЗАЦИЯ И АНАЛИЗ РЕЗУЛЬТАТОВ', 1, 'ch3')

    add_sub_heading(doc, '3.1. Апробация математических моделей на демонстрационных данных')
    track('3.1. Апробация математических моделей на демонстрационных данных', 2)

    add_body_p(
        doc,
        r'Финансовая модель проверена на 10-недельной истории в seed.ts (55 уроков по 2 200 ₽/ч, нагрузка от 3 '
        r'до 8 занятий в неделю, суммарно 121 000 ₽). По (1.1)–(1.4) наклон тренда равен $k = +1\,133$ ₽/нед '
        r'при $R^2 = 0,973$ (таблица 3.1, рисунок 3.1): при базовом $\alpha = 0,40$ прогноз на 4 недели '
        r'составляет 67 848 ₽, при $\alpha = 0,75$ растёт до 71 650 ₽, а при сценарии +10% к ставке и +1 урок '
        r'в неделю достигает 83 433 ₽.'
    )

    add_gost_table(
        doc,
        'Таблица 3.1 — Прогноз выручки на 4 недели и оценка тем по Эббингаузу',
        ['Модель / сценарий', 'Параметры расчёта', 'Полученный результат'],
        [
            ['МНК + EMA (базовый сценарий)', r'$\alpha = 0,40$, ставка 0%, доп. ур. 0', '67 848 ₽ (снижение на 10% -> 61 063 ₽)'],
            ['МНК + EMA (свежие недели / рост)', r'$\alpha = 0,75$ / (+10%, +1 урок)', '71 650 ₽ / 83 433 ₽ на 4 недели'],
            ['Эббингауз: «Логарифмы» / «Параметры»', r'$S = 3,5$ и $2,8$ дн.; $\Delta t = 4,2$ и $2,1$ дн.', r'30% и 47% — требует повторения ($< 70\%$)'],
            ['Эббингауз: «Стереометрия» / «Производная»', r'$S = 4,5$ и $9,0$ дн.; $\Delta t = 3,0$ и $1,5$ дн.', '51% (повторить) / 85% (в норме, запас 1,7 дн.)'],
        ],
        col_widths_cm=[5.6, 5.2, 5.7],
        font_size=9.5
    )

    add_figure(doc, 'fig3_1_revenue_forecast.png', 'Рисунок 3.1 — Моделирование недельной выручки репетитора (МНК + EMA + «Что-если»)')

    add_body_p(
        doc,
        r'При апробации кривой забывания (рисунок 3.2) темы «Параметры» ($S = 2,8$ дн.) и «Логарифмические '
        r'неравенства» ($S = 3,5$ дн.) опустились ниже порога $R_{\min} = 0,70$ и отобразились на дашборде. '
        r'После сдачи ДЗ по теме «Параметры» на 90% стабильность по (1.6) возрастает до $S^{\prime} = 4,43$ дня, '
        r'удлиняя безопасный интервал повторения. Скоринг свободных часов рабочего дня 10:00–19:00 при занятых '
        r'14:00 и 16:00 (рисунок 3.3) присваивает по 98 баллов окнам 15:00 и 17:00, 91 балл часу 13:00 и штрафует '
        r'удалённые промежутки 11:00–12:00 (18 и 26) и 18:00–19:00 (по 33 балла).'
    )

    add_figure(doc, 'fig3_2_ebbinghaus.png', 'Рисунок 3.2 — Кривые забывания Эббингауза и эффект закрепления после ДЗ')
    add_figure(doc, 'fig3_3_slot_scoring.png', 'Рисунок 3.3 — Скоринг свободных окон расписания при занятых часах 14:00 и 16:00')

    add_sub_heading(doc, '3.2. Оптимизация производительности и проверка безопасности')
    track('3.2. Оптимизация производительности и проверка безопасности', 2)

    add_body_p(
        doc,
        'После подключения библиотеки Recharts начальный JS-бандл вырос с 283,98 до 808,33 КБ (превысив '
        'лимит Vite 500 КБ). Перевод маршрутов на React.lazy (вынос CartesianChart 402,66 КБ и AreaChart '
        '19,59 КБ в отдельные чанки) и отложенное подключение веб-шрифтов (media="print" onload="this.media=\'all\'") '
        'снизили стартовый бандл на 63,3% — до 296,84 КБ (93,90 КБ gzip) при оценке Lighthouse 99–100 и FCP/LCP '
        '0,8 с (docs/METRICS.md, таблица 3.2, рисунок 3.4) [2, 17].'
    )

    add_gost_table(
        doc,
        'Таблица 3.2 — Этапы оптимизации клиентской сборки и результаты проверки защиты',
        ['Этап / проверяемый сценарий', 'Параметры / ожидаемый код', 'Фактический результат'],
        [
            ['Этап 1 -> 2: База -> Монолит (+Recharts)', 'JS min / gzip', '283,98 КБ -> 808,33 КБ (предупреждение > 500 КБ)'],
            ['Этап 3 -> Финал: Code-splitting + СБП', 'JS min / gzip, oxlint, Vitest', '296,84 КБ (93,90 КБ gzip); 0 warnings (oxlint); 8/8 тестов (532 мс)'],
            ['Изоляция ролей (студент -> /dashboard и др.)', 'Отказ HTTP 403', 'Подтверждено 403 Forbidden (также на /students/:id и /threshold)'],
            ['Удалённый путь mark-paid / отмена COMPLETED', 'HTTP 404 / HTTP 409', 'Подтверждено: 404 Not Found и 409 Conflict'],
            ['Docker E2E: внеплановая заявка + СБП-откат', 'REQUESTED (3300 ₽); REPORTED -> UNPAID', 'Пройдено на localhost:8080; итоги 105 600 и 15 400 ₽ сошлись'],
        ],
        col_widths_cm=[5.8, 4.3, 6.4],
        font_size=9.5
    )

    add_figure(doc, 'fig3_4_performance.png', 'Рисунок 3.4 — Динамика размера начального клиентского JS-бандла')

    add_sub_heading(doc, '3.3. Ограничения реализации и направления развития')
    track('3.3. Ограничения реализации и направления развития', 2)

    add_body_p(
        doc,
        'К осознанным границам текущей версии относятся фиксация расписания в едином часовом поясе (МСК, UTC+3), '
        'ручная сверка СБП-переводов без платного эквайринга и отсутствие встроенной видеосвязи. В ходе дальнейшего '
        'развития в выпускную квалификационную работу целесообразно добавить Telegram-уведомления о заявках и '
        'темах повторения, персональные часовые пояса и интерактивную математическую доску на базе WebRTC/Canvas.'
    )

    # ==================== ЗАКЛЮЧЕНИЕ ====================
    add_major_heading(doc, 'ЗАКЛЮЧЕНИЕ', page_break=True)
    track('ЗАКЛЮЧЕНИЕ', 1, 'conclusion')

    add_body_p(
        doc,
        'В ходе курсовой работы спроектировано, реализовано и проверено fullstack веб-приложение для управления '
        'деятельностью репетитора («TutorMath CRM»). Проведённый анализ восьми конкурентных сервисов подтвердил '
        'востребованность автономного инструмента без комиссий, объединяющего гибкий график и расчёты по СБП.'
    )
    add_body_p(
        doc,
        r'Построена реляционная БД на SQLite и Prisma ORM из 7 сущностей, реализован сквозной процесс плановых '
        r'и внеплановых заявок, проверки домашних заданий и транзакционной СБП-корзины, а также интегрированы '
        r'три математические модели (МНК+EMA с трендом $k = +1\,133$ ₽/нед при $R^2 = 0,973$, кривая Эббингауза '
        r'и скоринг окон). Аудит и тесты подтвердили изоляцию RBAC (403/404/409), уменьшение начального '
        r'JS-бандла на 63,3% (до 296,84 КБ), прохождение 8/8 тестов Vitest, нуль предупреждений oxlint и '
        r'работоспособность стенда Docker Compose и конвейера CI/CD.'
    )

    # ==================== СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ ====================
    add_major_heading(doc, 'СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ', page_break=True)
    track('СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ', 1, 'sources')

    sources = [
        '1. Фримен, А. Основы TypeScript / А. Фримен. — 3-е изд. — СПб. : Питер, 2024. — 576 с. — ISBN 978-5-4461-2215-8.',
        '2. Бэнкс, А. React : современные шаблоны для разработки приложений / А. Бэнкс, Е. Порселло. — 2-е изд. — СПб. : Питер, 2022. — 318 с.',
        '3. Каскиаро, М. Node.js. Шаблоны проектирования / М. Каскиаро, Л. Маммино. — М. : ДМК Пресс, 2017. — 396 с.',
        '4. Фаулер, М. Архитектура корпоративных программных приложений / М. Фаулер. — М. : Вильямс, 2006. — 544 с.',
        '5. Дейт, К. Дж. Введение в системы баз данных / К. Дж. Дейт. — 8-е изд. — М. : Вильямс, 2005. — 1328 с.',
        '6. Кремер, Н. Ш. Эконометрика : учебник / Н. Ш. Кремер, Б. А. Путко. — М. : ЮНИТИ-ДАНА, 2002. — 311 с.',
        '7. Лукашин, Ю. П. Адаптивные методы краткосрочного прогнозирования временных рядов / Ю. П. Лукашин. — М. : Финансы и статистика, 2003. — 416 с.',
        '8. Hyndman, R. J. Forecasting: Principles and Practice [Электронный ресурс] / R. J. Hyndman, G. Athanasopoulos. — 3rd ed. — OTexts, 2021. — Режим доступа: https://otexts.com/fpp3/',
        '9. Fielding, R. T. Architectural Styles and the Design of Network-based Software Architectures [Электронный ресурс] / R. T. Fielding. — Irvine : UCI, 2000. — Режим доступа: https://ics.uci.edu/~fielding/pubs/dissertation/top.htm',
        '10. Murre, J. M. J. Replication and Analysis of Ebbinghaus\' Forgetting Curve [Электронный ресурс] / J. M. J. Murre, J. Dros // PLOS ONE. — 2015. — № 7. — Режим доступа: https://doi.org/10.1371/journal.pone.0120644',
        '11. Woźniak, P. A. Spaced Repetition & Memory Optimization [Электронный ресурс] / P. A. Woźniak. — Режим доступа: https://www.supermemo.com',
        '12. Буймов, А. Г. Вероятностная модель эффекта повторений в обучении [Электронный ресурс] / А. Г. Буймов, Б. А. Буймов // КиберЛенинка. — Режим доступа: https://cyberleninka.ru/article/n/veroyatnostnaya-model-effekta-povtoreniy-v-obuchenii',
        '13. Иголкина, М. И. Метод интервальных повторений при обучении [Электронный ресурс] / М. И. Иголкина, В. С. Язынина // КиберЛенинка. — Режим доступа: https://cyberleninka.ru/article/n/metod-intervalnyh-povtoreniy-pri-obuchenii-inostrannym-yazykam',
        '14. Михайлов, И. Э. Метод модификации последовательности интервального повторения [Электронный ресурс] / И. Э. Михайлов, П. В. Балакшин // КиберЛенинка. — Режим доступа: https://cyberleninka.ru/article/n/metod-modifikatsii-posledovatelnosti-intervalnogo-povtoreniya-osnovannyy-na-aktivnosti-polzovatelya-v-seti-internet',
        '15. CRM-система в сфере образования [Электронный ресурс] // КиберЛенинка. — Режим доступа: https://cyberleninka.ru/article/n/crm-sistema-v-sfere-obrazovaniya',
        '16. К вопросу о выборе CRM-системы для образовательной организации [Электронный ресурс] // КиберЛенинка. — Режим доступа: https://cyberleninka.ru/article/n/k-voprosu-o-vybore-crm-sistemy-dlya-obrazovatelnoy-organizatsii-s-ogranichennym-naborom-uslug',
        '17. React Official Documentation [Электронный ресурс]. — Режим доступа: https://react.dev',
        '18. TypeScript Documentation [Электронный ресурс]. — Режим доступа: https://www.typescriptlang.org',
        '19. Prisma ORM & SQLite Documentation [Электронный ресурс]. — Режим доступа: https://www.prisma.io ; https://www.sqlite.org',
        '20. Express.js & Docker Documentation [Электронный ресурс]. — Режим доступа: https://expressjs.com ; https://www.docker.com',
        '21. Современный учебник JavaScript [Электронный ресурс]. — Режим доступа: https://learn.javascript.ru',
    ]
    for s in sources:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.left_indent = Cm(0.8)
        p.paragraph_format.first_line_indent = Cm(-0.8)
        p.paragraph_format.line_spacing = 1.15
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(2)
        r = p.add_run(s)
        set_run_font(r, size_pt=12.5)

    # ==================== ПРИЛОЖЕНИЕ А (КОМПАКТНОЕ) ====================
    add_major_heading(doc, 'ПРИЛОЖЕНИЕ А. КЛЮЧЕВЫЕ ФРАГМЕНТЫ КОДА И СБОРКА КЛИЕНТА', page_break=True)
    track('ПРИЛОЖЕНИЕ А. КЛЮЧЕВЫЕ ФРАГМЕНТЫ КОДА И СБОРКА КЛИЕНТА', 1, 'appA')

    add_body_p(
        doc,
        'Ниже приведены ключевые фрагменты серверного ядра (forgettingCurve.ts, revenueForecast.ts, '
        'finances.ts) и разбивка чанков финальной клиентской сборки Vite (таблица А.1).'
    )

    add_code_block(
        doc,
        'Листинг А.1 — Кривая Эббингауза (server/src/math/forgettingCurve.ts)',
        """export function calculateRetention(daysElapsed: number, stabilityDays: number): number {
  const safeDays = Math.max(0, daysElapsed);
  const safeStability = Math.max(0.5, stabilityDays);
  return Number(Math.max(0, Math.min(1, Math.exp(-safeDays / safeStability))).toFixed(4));
}

export function updateStabilityAfterReview(currentStability: number, scorePercent: number): number {
  const safeS = Math.max(1.0, currentStability);
  if (scorePercent >= 70) {
    return Number(Math.min(60, safeS * (1.25 + (scorePercent - 70) / 60)).toFixed(2));
  }
  return Number(Math.max(1.5, safeS * 0.75).toFixed(2));
}"""
    )

    add_code_block(
        doc,
        'Листинг А.2 — Прогнозирование недельной выручки МНК + EMA (server/src/math/revenueForecast.ts)',
        """export function buildRevenueForecast(history: WeeklyRevenuePoint[], forecastWeeks = 4, whatIf: WhatIfParams = {}) {
  const alpha = Math.max(0.05, Math.min(0.95, whatIf.alpha ?? 0.4));
  const rateMultiplier = whatIf.rateMultiplier ?? 1;
  const extraRevenue = (whatIf.extraWeeklyLessons ?? 0) * (whatIf.avgLessonPrice ?? 2000);
  const rawValues = history.map((h) => h.revenue);
  const regression = calculateLinearRegression(rawValues);
  const emaSeries = calculateEMA(rawValues, alpha);
  const lastEma = emaSeries.length > 0 ? emaSeries[emaSeries.length - 1] : 0;

  for (let step = 1; step <= forecastWeeks; step++) {
    const trendAdjusted = lastEma + regression.slope * step * 0.5;
    const projected = Math.max(0, Math.round(trendAdjusted * rateMultiplier + extraRevenue));
  }
}"""
    )

    add_code_block(
        doc,
        'Листинг А.3 — Пакетная оплата из корзины в ACID-транзакции (server/src/routes/finances.ts)',
        """const payment = await prisma.$transaction(async (tx) => {
  const created = await tx.payment.create({
    data: {
      tutorId: tutor.id, studentId, amount, lessonsCount: lessons.length,
      status: 'REPORTED', phoneSnapshot: tutor.paymentPhone, bankSnapshot: tutor.paymentBank, paidAt: new Date(),
    },
  });
  await tx.lesson.updateMany({
    where: { id: { in: uniqueLessonIds } },
    data: { billingStatus: 'PAYMENT_REPORTED', paymentId: created.id },
  });
  return created;
});"""
    )

    add_gost_table(
        doc,
        'Таблица А.1 — Чанки финальной production-сборки клиента (Vite 8.4) и перечисления БД',
        ['Чанк сборки / Перечисление БД', 'Размер / допустимые значения', 'Назначение'],
        [
            ['index-*.js / index-*.css', '296,84 КБ (93,90 КБ gzip); 34,92 КБ', 'Ядро React, маршрутизатор, AuthProvider, Tailwind CSS v4'],
            ['CartesianChart / AreaChart', '402,66 КБ / 19,59 КБ (min)', 'Графики прогноза МНК+EMA и Эббингауза (ленивая загрузка)'],
            ['TutorDashboard & StudentCabinet', '70,12 КБ и 21,46 КБ (min)', 'Рабочий центр репетитора и СБП-корзина ученика'],
            ['LessonStatus (schema.prisma)', 'REQUESTED, SCHEDULED, COMPLETED, CANCELLED, REJECTED, EXPIRED', 'Жизненный цикл заявки и проведения занятия'],
            ['BillingStatus / PaymentStatus', 'UNPAID, PAYMENT_REPORTED, PAID / REPORTED, PAID, REJECTED', 'Состояние урока в корзине и сверка пакетного перевода'],
        ],
        col_widths_cm=[4.8, 5.2, 6.5],
        font_size=9.5
    )

    # ==================== ПРИЛОЖЕНИЕ Б (КОМПАКТНОЕ) ====================
    add_major_heading(doc, 'ПРИЛОЖЕНИЕ Б. ИНСТРУКЦИЯ ПО ЗАПУСКУ И ПРОВЕРКЕ КАЧЕСТВА', page_break=True)
    track('ПРИЛОЖЕНИЕ Б. ИНСТРУКЦИЯ ПО ЗАПУСКУ И ПРОВЕРКЕ КАЧЕСТВА', 1, 'appB')

    add_body_p(
        doc,
        'Система поддерживает однокликовый запуск в Docker Compose (порт 8080), локальный запуск без Docker '
        'через Node.js и SQLite (порты 4000 и 5173) и ручную проверку типов, тестов и сборки.'
    )

    add_code_block(
        doc,
        'Листинг Б.1 — Команды запуска, проверки качества и контейнеризации',
        """# 1. Однокликовый запуск в Windows:
START.bat          # Docker-стенд: Nginx (:8080) + Node/SQLite API (:4000)
STOP.bat           # Остановка Docker-контейнеров с сохранением данных
START-LOCAL.bat    # Автономный запуск без Docker (Node.js + SQLite dev.db)

# 2. Проверка сервера и математического ядра:
cd server
npm ci && npx prisma generate && npx prisma db push && npm run prisma:seed
npm run lint       # tsc --noEmit (0 ошибок)
npm test           # vitest run src (8/8 unit-тестов)

# 3. Проверка и сборка клиента:
cd ../client
npm ci && npm run lint   # oxlint (0 warnings, 0 errors на 26 файлах)
npm run build            # tsc -b && vite build (~296.84 kB / 93.90 kB gzip)"""
    )
