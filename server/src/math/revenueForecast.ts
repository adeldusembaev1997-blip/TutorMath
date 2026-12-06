export interface RegressionResult {
  slope: number;
  intercept: number;
  rSquared: number;
}

export interface WeeklyRevenuePoint {
  weekLabel: string;
  revenue: number;
  lessonsCount?: number;
}

export interface ForecastPoint {
  weekLabel: string;
  actualRevenue: number | null;
  olsTrend: number;
  emaValue: number;
  isForecast: boolean;
}

export interface WhatIfParams {
  alpha?: number;
  rateMultiplier?: number;
  extraWeeklyLessons?: number;
  avgLessonPrice?: number;
}

/**
 * Линейная регрессия методом наименьших квадратов (МНК / OLS) — строит прямую линию тренда выручки.
 */
export function calculateLinearRegression(values: number[]): RegressionResult {
  const n = values.length;
  if (n === 0) {
    return { slope: 0, intercept: 0, rSquared: 0 };
  }
  if (n === 1) {
    return { slope: 0, intercept: values[0], rSquared: 1 };
  }

  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let numerator = 0;
  let denomX = 0;
  let denomY = 0;
  for (let i = 0; i < n; i++) {
    const dx = i - meanX;
    const dy = values[i] - meanY;
    numerator += dx * dy;
    denomX += dx * dx;
    denomY += dy * dy;
  }

  const slope = denomX === 0 ? 0 : numerator / denomX;
  const intercept = meanY - slope * meanX;

  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const predicted = slope * i + intercept;
    ssRes += (values[i] - predicted) ** 2;
  }

  const rSquared = denomY === 0 ? 1 : Math.max(0, Math.min(1, 1 - ssRes / denomY));

  return {
    slope: Number(slope.toFixed(2)),
    intercept: Number(intercept.toFixed(2)),
    rSquared: Number(rSquared.toFixed(4)),
  };
}

/**
 * Экспоненциальное скользящее среднее (EMA): E_t = alpha * y_t + (1 - alpha) * E_{t-1}.
 * Чем выше alpha, тем сильнее прогноз реагирует на самые свежие недели.
 */
export function calculateEMA(values: number[], alpha = 0.4): number[] {
  if (values.length === 0) return [];
  const safeAlpha = Math.max(0.05, Math.min(0.95, alpha));
  const ema: number[] = [values[0]];
  for (let i = 1; i < values.length; i++) {
    const next = safeAlpha * values[i] + (1 - safeAlpha) * ema[i - 1];
    ema.push(Number(next.toFixed(2)));
  }
  return ema;
}

/**
 * Собирает единый массив для графика: история по неделям + прогноз на 4 недели вперёд
 * с учётом ползунков симулятора «Что-если» (ставка и доп. уроки).
 */
export function buildRevenueForecast(
  history: WeeklyRevenuePoint[],
  forecastWeeks = 4,
  whatIf: WhatIfParams = {},
) {
  const alpha = Math.max(0.05, Math.min(0.95, whatIf.alpha ?? 0.4));
  const rateMultiplier = whatIf.rateMultiplier ?? 1;
  const extraWeeklyLessons = whatIf.extraWeeklyLessons ?? 0;
  const avgLessonPrice = whatIf.avgLessonPrice ?? 2000;

  const rawValues = history.map((h) => h.revenue);
  const regression = calculateLinearRegression(rawValues);
  const emaSeries = calculateEMA(rawValues, alpha);

  const points: ForecastPoint[] = history.map((item, idx) => ({
    weekLabel: item.weekLabel,
    actualRevenue: Math.round(item.revenue),
    olsTrend: Math.max(0, Math.round(regression.slope * idx + regression.intercept)),
    emaValue: Math.max(0, Math.round(emaSeries[idx] ?? item.revenue)),
    isForecast: false,
  }));

  const lastEma = emaSeries.length > 0 ? emaSeries[emaSeries.length - 1] : 0;
  const extraRevenue = extraWeeklyLessons * avgLessonPrice;

  for (let step = 1; step <= forecastWeeks; step++) {
    const x = history.length - 1 + step;
    const baseOls = Math.max(0, regression.slope * x + regression.intercept);
    const adjustedOls = Math.round(baseOls * rateMultiplier + extraRevenue);
    // Blend EMA persistence with OLS directional momentum for realistic horizon projection
    const projectedEma = Math.max(
      0,
      Math.round((lastEma + regression.slope * step * 0.5) * rateMultiplier + extraRevenue),
    );

    points.push({
      weekLabel: `+${step} нед.`,
      actualRevenue: null,
      olsTrend: adjustedOls,
      emaValue: projectedEma,
      isForecast: true,
    });
  }

  const forecastOnly = points.filter((p) => p.isForecast);
  const projected4WeeksTotal = forecastOnly.reduce((acc, p) => acc + p.emaValue, 0);

  return {
    regression,
    alpha,
    projected4WeeksTotal,
    points,
  };
}
