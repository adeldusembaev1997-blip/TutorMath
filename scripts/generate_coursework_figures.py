from pathlib import Path
import math
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patches as patches
import numpy as np

OUT = Path(__file__).resolve().parent.parent / 'docs' / 'coursework_figures'
OUT.mkdir(parents=True, exist_ok=True)

plt.rcParams['font.family'] = 'DejaVu Sans'
plt.rcParams['axes.edgecolor'] = '#D8D2C5'
plt.rcParams['axes.linewidth'] = 0.9

DARK = '#1A1917'
BLUE = '#2554E8'
GREEN = '#12946B'
CORAL = '#F05A3E'
YELLOW = '#F5B700'
BG = '#FBF9F5'
MUTED = '#6E6960'


def fig_competitors():
    services = ['Профи.ру', 'TutorOnline /\nФоксфорд', 'AlfaCRM /\nMoyKlass', 'TutorBird', 'TutorMath\nCRM']
    scores = [22, 42, 62, 65, 92]
    colors = ['#C9C2B5', '#B7B0A3', '#9CA3AF', '#6E6960', BLUE]

    fig, ax = plt.subplots(figsize=(8.6, 4.3), dpi=220)
    fig.patch.set_facecolor('white')
    ax.set_facecolor(BG)

    bars = ax.barh(services, scores, color=colors, edgecolor=DARK, linewidth=0.9, height=0.56)
    for bar, val in zip(bars, scores):
        ax.text(val + 1.8, bar.get_y() + bar.get_height() / 2, f'{val}%', va='center',
                fontsize=10, fontweight='bold', color=DARK)

    ax.set_xlim(0, 108)
    ax.set_xlabel('Индекс соответствия задачам частного репетитора (0–100%)', fontsize=10, color=DARK)
    ax.set_title('Сравнительная оценка покрытия целевых сценариев\nиндивидуального репетиторства',
                 fontsize=12, fontweight='bold', color=DARK, pad=12)
    ax.grid(axis='x', linestyle='--', alpha=0.45, color='#C9C2B5')
    ax.set_axisbelow(True)
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    plt.tight_layout()
    plt.savefig(OUT / 'fig1_1_competitors.png', dpi=220)
    plt.close()


def _draw_box(ax, x, y, w, h, title, subtitle, facecolor='#FFFFFF', edgecolor=DARK, title_color=DARK):
    box = patches.FancyBboxPatch(
        (x, y), w, h, boxstyle='round,pad=0.02,rounding_size=0.03',
        facecolor=facecolor, edgecolor=edgecolor, linewidth=1.4
    )
    ax.add_patch(box)
    ax.text(x + w / 2, y + h * 0.63, title, ha='center', va='center',
            fontsize=10, fontweight='bold', color=title_color)
    ax.text(x + w / 2, y + h * 0.30, subtitle, ha='center', va='center',
            fontsize=8.3, color=MUTED if title_color == DARK else '#E4DFD4')


def fig_architecture():
    fig, ax = plt.subplots(figsize=(9.5, 4.8), dpi=220)
    fig.patch.set_facecolor('white')
    ax.set_facecolor('white')
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 5.2)
    ax.axis('off')

    ax.text(5.0, 4.92, 'Клиент-серверная архитектура и контур CI/CD TutorMath CRM',
            ha='center', va='center', fontsize=12, fontweight='bold', color=DARK)

    # Top row: runtime chain
    _draw_box(ax, 0.3, 2.55, 2.1, 1.75, 'Браузер (Client)', 'React 19 + TypeScript\nVite + Tailwind CSS\nRecharts + React.lazy', facecolor=BG)
    _draw_box(ax, 2.9, 2.55, 1.8, 1.75, 'Nginx Proxy', 'Порт 8080 -> :80\nСтатика SPA\nПрокси /api/*', facecolor='#F4F7FF', edgecolor=BLUE)
    _draw_box(ax, 5.2, 2.55, 2.3, 1.75, 'REST API (Server)', 'Node.js 22 + Express 5\nJWT + RBAC (requireRole)\nМат. ядро (МНК, EMA,\nЭббингауз, Скоринг)', facecolor='#EBF9F4', edgecolor=GREEN)
    _draw_box(ax, 8.0, 2.55, 1.7, 1.75, 'БД SQLite', 'Prisma ORM 6\ndev.db / Docker vol.\nТранзакции оплат', facecolor=DARK, edgecolor=DARK, title_color=YELLOW)

    arrow_kw = dict(arrowstyle='<->', color=DARK, lw=1.4, mutation_scale=13)
    for (x1, x2) in [(2.44, 2.86), (4.74, 5.16), (7.54, 7.96)]:
        ax.annotate('', xy=(x2, 3.42), xytext=(x1, 3.42), arrowprops=arrow_kw)

    # Bottom row: CI/CD pipeline
    _draw_box(ax, 0.5, 0.35, 2.6, 1.3, 'GitHub Repository', 'Push / PR в ветку main\nИсходный код + Prisma schema', facecolor='#FFFFFF')
    _draw_box(ax, 3.7, 0.35, 2.8, 1.3, 'GitHub Actions (CI)', 'tsc, oxlint (0 warn),\nVitest (8/8), Docker E2E/RBAC', facecolor='#FFFDF5', edgecolor=YELLOW)
    _draw_box(ax, 7.1, 0.35, 2.4, 1.3, 'CD & Хостинг', 'GHCR Docker Images\nRender (API) + Vercel (UI)', facecolor='#FFF5F2', edgecolor=CORAL)

    arrow_one = dict(arrowstyle='->', color=CORAL, lw=1.4, mutation_scale=13)
    ax.annotate('', xy=(3.66, 1.0), xytext=(3.14, 1.0), arrowprops=arrow_one)
    ax.annotate('', xy=(7.06, 1.0), xytext=(6.54, 1.0), arrowprops=arrow_one)

    plt.tight_layout()
    plt.savefig(OUT / 'fig2_1_architecture.png', dpi=220)
    plt.close()


def fig_workflow():
    fig, ax = plt.subplots(figsize=(9.5, 4.6), dpi=220)
    fig.patch.set_facecolor('white')
    ax.set_facecolor('white')
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 5.0)
    ax.axis('off')

    ax.text(5.0, 4.72, 'Жизненный цикл урока: заявки, проведение и пакетная оплата СБП',
            ha='center', va='center', fontsize=11.8, fontweight='bold', color=DARK)

    # Row 1: Booking
    _draw_box(ax, 0.3, 2.85, 2.2, 1.35, 'REQUESTED (Заявка)', 'По графику / Вне графика\nТаймер expiresAt', facecolor='#FFFDF5', edgecolor=YELLOW)
    _draw_box(ax, 3.2, 2.85, 2.2, 1.35, 'SCHEDULED', 'Подтверждён репетитором\nили назначен вручную', facecolor='#F4F7FF', edgecolor=BLUE)
    _draw_box(ax, 6.2, 2.85, 2.3, 1.35, 'COMPLETED', 'Урок проведён + балл %\nUpsert темы Эббингауза', facecolor='#EBF9F4', edgecolor=GREEN)
    _draw_box(ax, 0.3, 1.15, 2.2, 1.1, 'REJECTED / EXPIRED /\nCANCELLED', 'Слот расписания\nосвобождается', facecolor='#FFF5F2', edgecolor=CORAL)

    # Row 2: Payment cart
    _draw_box(ax, 3.2, 0.5, 2.1, 1.35, 'UNPAID (Корзина)', 'Накопление уроков\nдля оплаты пачкой', facecolor='#FFF5F2', edgecolor=CORAL)
    _draw_box(ax, 5.8, 0.5, 2.0, 1.35, 'PAYMENT_REPORTED', 'Ученик перевёл по СБП\nи отметил чек', facecolor='#FEF3C7', edgecolor=YELLOW)
    _draw_box(ax, 8.2, 0.5, 1.5, 1.35, 'PAID', 'Подтверждено\nИдёт в выручку', facecolor='#EBF9F4', edgecolor=GREEN)

    arr = dict(arrowstyle='->', color=DARK, lw=1.3, mutation_scale=12)
    ax.annotate('', xy=(3.16, 3.52), xytext=(2.54, 3.52), arrowprops=arr)
    ax.text(2.85, 3.72, 'Одобрить', ha='center', fontsize=7.5, color=GREEN, fontweight='bold')

    ax.annotate('', xy=(6.16, 3.52), xytext=(5.44, 3.52), arrowprops=arr)
    ax.text(5.80, 3.72, 'Проведён', ha='center', fontsize=7.5, color=BLUE, fontweight='bold')

    ax.annotate('', xy=(1.4, 2.30), xytext=(1.4, 2.82), arrowprops=arr)
    ax.text(2.15, 2.55, 'Отказ / Таймаут', ha='center', fontsize=7.5, color=CORAL)

    ax.annotate('', xy=(4.6, 1.90), xytext=(6.8, 2.82), arrowprops=arr)
    ax.text(5.45, 2.55, 'Цена > 0 ₽', ha='center', fontsize=7.8, color=DARK, fontweight='bold')

    ax.annotate('', xy=(5.76, 1.18), xytext=(5.34, 1.18), arrowprops=arr)
    ax.annotate('', xy=(8.16, 1.18), xytext=(7.84, 1.18), arrowprops=arr)

    ax.annotate('', xy=(4.25, 0.45), xytext=(6.8, 0.45),
                arrowprops=dict(arrowstyle='->', color=CORAL, lw=1.3, connectionstyle='arc3,rad=-0.18'))
    ax.text(5.55, 0.08, 'Оплата отклонена — возврат уроков в корзину', ha='center', fontsize=7.6, color=CORAL, fontweight='bold')

    plt.tight_layout()
    plt.savefig(OUT / 'fig2_2_lesson_payment_flow.png', dpi=220)
    plt.close()


def fig_revenue_forecast():
    # Exact 10-week history from server/prisma/seed.ts
    weekly_counts = [3, 4, 4, 5, 5, 6, 6, 7, 7, 8]
    rate = 2200
    y = np.array([c * rate for c in weekly_counts], dtype=float)
    x = np.arange(len(y))
    n = len(y)

    # OLS
    slope, intercept = np.polyfit(x, y, 1)
    r2 = 1 - np.sum((y - (slope * x + intercept)) ** 2) / np.sum((y - np.mean(y)) ** 2)

    # EMA alpha=0.4
    alpha = 0.4
    ema = [y[0]]
    for val in y[1:]:
        ema.append(alpha * val + (1 - alpha) * ema[-1])

    labels = [f'Нед {i+1}' for i in range(n)] + [f'+{s} нед' for s in range(1, 5)]
    x_all = np.arange(n + 4)

    ols_all = slope * x_all + intercept
    last_ema = ema[-1]

    ema_base = list(ema)
    ema_whatif = list(ema)
    for s in range(1, 5):
        base_f = max(0.0, last_ema + 0.5 * slope * s)
        wi_f = max(0.0, (last_ema + 0.5 * slope * s) * 1.1 + 1 * rate)
        ema_base.append(base_f)
        ema_whatif.append(wi_f)

    fig, ax = plt.subplots(figsize=(8.8, 4.4), dpi=220)
    fig.patch.set_facecolor('white')
    ax.set_facecolor(BG)

    ax.bar(x, y, width=0.58, color='#DFDAD0', edgecolor='#B5AEA0', label='Фактическая выручка (₽)')
    ax.plot(x_all, ols_all, color=BLUE, linewidth=2.2, linestyle='--',
            label=f'Линейный тренд МНК (k = +{slope:.0f} ₽/нед, R² = {r2:.3f})')
    ax.plot(x_all, ema_base, color=CORAL, marker='o', markersize=4.5, linewidth=2.2,
            label='Базовый прогноз EMA (α = 0.40)')
    ax.plot(x_all[n - 1:], ema_whatif[n - 1:], color=GREEN, marker='s', markersize=4.5, linewidth=2.2,
            label='Сценарий «Что-если» (+10% ставка, +1 урок/нед)')

    ax.axvline(n - 0.5, color=DARK, linestyle=':', linewidth=1.2)
    ax.set_ylim(0, max(ema_whatif) * 1.16)
    ax.text(n - 0.35, max(ema_whatif) * 1.07, 'Горизонт прогноза →', fontsize=8.5, color=DARK, fontweight='bold')

    ax.set_xticks(x_all)
    ax.set_xticklabels(labels, rotation=25, fontsize=8.5)
    ax.set_ylabel('Выручка за неделю, ₽', fontsize=9.5, color=DARK)
    ax.set_title('Моделирование недельной выручки репетитора (МНК + EMA + «Что-если»)',
                 fontsize=11.5, fontweight='bold', color=DARK, pad=10)
    ax.grid(axis='y', linestyle='--', alpha=0.45, color='#C9C2B5')
    ax.legend(fontsize=8.2, loc='upper left', framealpha=0.95)
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    plt.tight_layout()
    plt.savefig(OUT / 'fig3_1_revenue_forecast.png', dpi=220)
    plt.close()


def fig_ebbinghaus():
    t = np.linspace(0, 21, 220)
    topics = [
        ('Параметры (S = 2.8 дн.)', 2.8, CORAL, '-'),
        ('Логарифмы (S = 3.5 дн.)', 3.5, YELLOW, '-'),
        ('Стереометрия (S = 4.5 дн.)', 4.5, BLUE, '-'),
        ('Производная (S = 9.0 дн.)', 9.0, GREEN, '-'),
    ]

    fig, ax = plt.subplots(figsize=(8.8, 4.4), dpi=220)
    fig.patch.set_facecolor('white')
    ax.set_facecolor(BG)

    for label, s, col, ls in topics:
        r = np.exp(-t / s) * 100
        ax.plot(t, r, label=label, color=col, linestyle=ls, linewidth=2.3)

    # Reinforced curve after 90% review on Parameters (S_new = 2.8 * (1.25 + (90-70)/60) = 4.43)
    s_new = round(2.8 * (1.25 + (90 - 70) / 60), 2)
    r_new = np.exp(-t / s_new) * 100
    ax.plot(t, r_new, label=f'Параметры после ДЗ на 90% (S = {s_new} дн.)',
            color=CORAL, linestyle='--', linewidth=2.0)

    ax.axhline(70, color=DARK, linestyle=':', linewidth=1.4, label='Порог повторения R_min = 70%')
    ax.set_xlim(0, 21)
    ax.set_ylim(0, 105)
    ax.set_xlabel('Время после последнего повторения t, дней', fontsize=9.5, color=DARK)
    ax.set_ylabel('Оценка сохранности знаний R(t), %', fontsize=9.5, color=DARK)
    ax.set_title('Кривые забывания Эббингауза R(t) = exp(-t / S) для тем ученика',
                 fontsize=11.5, fontweight='bold', color=DARK, pad=10)
    ax.grid(True, linestyle='--', alpha=0.4, color='#C9C2B5')
    ax.legend(fontsize=8.2, loc='upper right', framealpha=0.95)
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    plt.tight_layout()
    plt.savefig(OUT / 'fig3_2_ebbinghaus.png', dpi=220)
    plt.close()


def fig_slot_scoring():
    booked = {14, 16}
    hours = list(range(10, 20))
    w = dict(compactness=0.4, peak=0.25, gapPenalty=0.25, overloadPenalty=0.1)
    scores = []
    colors = []
    current_load = len(booked)
    max_daily = 6
    overload_ratio = current_load / max_daily

    for h in hours:
        if h in booked:
            scores.append(0)
            colors.append('#D8D2C5')
            continue
        has_prev = (h - 1) in booked
        has_next = (h + 1) in booked
        adj = has_prev or has_next
        compactness = 1.0 if adj else 0.0
        peak = 1.0 if 15 <= h <= 19 else (0.7 if 12 <= h <= 14 else 0.4)
        min_dist = min(abs(b - h) for b in booked)
        gap_pen = 1.0 if (not adj and 2 <= min_dist <= 3) else 0.0
        ov_pen = overload_ratio * 0.5
        raw = w['compactness'] * compactness + w['peak'] * peak - w['gapPenalty'] * gap_pen - w['overloadPenalty'] * ov_pen
        min_p = -(w['gapPenalty'] + w['overloadPenalty'])
        max_p = w['compactness'] + w['peak']
        norm = round(max(0, min(100, ((raw - min_p) / (max_p - min_p)) * 100)))
        scores.append(norm)
        colors.append(GREEN if norm >= 80 else (BLUE if gap_pen == 0 else CORAL))

    labels = [f'{h}:00' + ('\n(занято)' if h in booked else '') for h in hours]
    fig, ax = plt.subplots(figsize=(8.8, 4.1), dpi=220)
    fig.patch.set_facecolor('white')
    ax.set_facecolor(BG)

    bars = ax.bar(labels, scores, color=colors, edgecolor=DARK, linewidth=0.9, width=0.6)
    for bar, s, h in zip(bars, scores, hours):
        txt = 'Занято' if h in booked else f'{s}'
        ax.text(bar.get_x() + bar.get_width() / 2, s + 2.5, txt, ha='center', fontsize=8.5,
                fontweight='bold', color=MUTED if h in booked else DARK)

    ax.set_ylim(0, 115)
    ax.set_ylabel('Интегральный рейтинг слота (0–100)', fontsize=9.5, color=DARK)
    ax.set_title('Скоринг свободных окон расписания при занятых часах 14:00 и 16:00',
                 fontsize=11.5, fontweight='bold', color=DARK, pad=10)
    ax.grid(axis='y', linestyle='--', alpha=0.45, color='#C9C2B5')
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    plt.tight_layout()
    plt.savefig(OUT / 'fig3_3_slot_scoring.png', dpi=220)
    plt.close()


def fig_performance():
    stages = ['Этап 1\nБазовый\nкаркас', 'Этап 2\nМонолит\n(+Recharts)', 'Этап 3\nCode-splitting\n(React.lazy)', 'Этап 4\nФинальный\nдизайн', 'Финал\n(заявки +\nкорзина СБП)']
    js_kb = [283.98, 808.33, 281.70, 295.59, 296.84]
    cols = ['#9CA3AF', CORAL, GREEN, BLUE, BLUE]

    fig, ax = plt.subplots(figsize=(8.8, 4.2), dpi=220)
    fig.patch.set_facecolor('white')
    ax.set_facecolor(BG)

    bars = ax.bar(stages, js_kb, color=cols, edgecolor=DARK, linewidth=0.9, width=0.52)
    for bar, v in zip(bars, js_kb):
        ax.text(bar.get_x() + bar.get_width() / 2, v + 16, f'{v:.1f} КБ', ha='center',
                fontsize=9, fontweight='bold', color=DARK)

    ax.axhline(500, color=CORAL, linestyle='--', linewidth=1.3, label='Порог предупреждения Vite (500 КБ)')
    ax.set_ylim(0, 930)
    ax.set_ylabel('Размер начального JS-бандла (min), КБ', fontsize=9.5, color=DARK)
    ax.set_title('Динамика размера начального клиентского JS-бандла по этапам оптимизации',
                 fontsize=11.5, fontweight='bold', color=DARK, pad=10)
    ax.legend(fontsize=8.5, loc='upper right')
    ax.grid(axis='y', linestyle='--', alpha=0.45, color='#C9C2B5')
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    plt.tight_layout()
    plt.savefig(OUT / 'fig3_4_performance.png', dpi=220)
    plt.close()


if __name__ == '__main__':
    fig_competitors()
    fig_architecture()
    fig_workflow()
    fig_revenue_forecast()
    fig_ebbinghaus()
    fig_slot_scoring()
    fig_performance()
    print('Generated 7 figures in', OUT)
