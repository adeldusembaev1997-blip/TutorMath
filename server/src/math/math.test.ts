import { describe, expect, it } from 'vitest';
import { buildRevenueForecast, calculateEMA, calculateLinearRegression } from './revenueForecast.js';
import { scoreDaySlots } from './slotScoring.js';
import {
  buildForgettingCurveSeries,
  calculateRetention,
  evaluateStudentTopics,
  updateStabilityAfterReview,
} from './forgettingCurve.js';

describe('Math Core: Revenue Forecast (OLS + EMA)', () => {
  it('computes exact OLS slope and R^2 on linear series', () => {
    const res = calculateLinearRegression([1000, 2000, 3000, 4000]);
    expect(res.slope).toBe(1000);
    expect(res.intercept).toBe(1000);
    expect(res.rSquared).toBe(1);
  });

  it('computes EMA with custom alpha', () => {
    const ema = calculateEMA([100, 200, 300], 0.5);
    expect(ema).toEqual([100, 150, 225]);
  });

  it('projects future weeks with What-If multipliers', () => {
    const history = [
      { weekLabel: 'Нед 1', revenue: 10000 },
      { weekLabel: 'Нед 2', revenue: 12000 },
      { weekLabel: 'Нед 3', revenue: 14000 },
    ];
    const base = buildRevenueForecast(history, 2, { alpha: 0.4, rateMultiplier: 1 });
    const boosted = buildRevenueForecast(history, 2, {
      alpha: 0.4,
      rateMultiplier: 1.2,
      extraWeeklyLessons: 2,
      avgLessonPrice: 2000,
    });
    expect(base.points).toHaveLength(5);
    expect(boosted.projected4WeeksTotal).toBeGreaterThan(base.projected4WeeksTotal);
  });
});

describe('Math Core: Slot Scoring', () => {
  it('rewards slots that close gaps or sit adjacent to booked hours', () => {
    const slots = scoreDaySlots({
      bookedHours: [14, 16],
      workStartHour: 10,
      workEndHour: 20,
      maxDailyLessons: 6,
    });
    const slot15 = slots.find((s) => s.hour === 15);
    const slot10 = slots.find((s) => s.hour === 10);
    expect(slot15?.isAvailable).toBe(true);
    expect(slot15?.score).toBeGreaterThan(slot10?.score ?? 0);
    expect(slot15?.reasons).toContain('Закрывает окно между уроками');
  });

  it('marks already booked hours as unavailable', () => {
    const slots = scoreDaySlots({
      bookedHours: [15],
      workStartHour: 14,
      workEndHour: 17,
      maxDailyLessons: 4,
    });
    expect(slots.find((s) => s.hour === 15)?.isAvailable).toBe(false);
  });
});

describe('Math Core: Ebbinghaus Forgetting Curve', () => {
  it('computes retention decay R = exp(-t / S)', () => {
    expect(calculateRetention(0, 5)).toBe(1);
    expect(calculateRetention(5, 5)).toBeCloseTo(Math.exp(-1), 3);
  });

  it('increases stability on strong review score and decreases on low score', () => {
    expect(updateStabilityAfterReview(4, 90)).toBeGreaterThan(4);
    expect(updateStabilityAfterReview(4, 50)).toBeLessThan(4);
  });

  it('flags topics below threshold for review', () => {
    const now = new Date('2026-11-28T12:00:00Z');
    const results = evaluateStudentTopics(
      [
        {
          id: 't1',
          topicName: 'Логарифмы',
          subject: 'Математика',
          stabilityDays: 3,
          lastReviewedAt: new Date('2026-11-20T12:00:00Z'), // 8 days ago -> exp(-8/3) ~ 0.069
          masteryScore: 80,
        },
        {
          id: 't2',
          topicName: 'Производная',
          subject: 'Математика',
          stabilityDays: 10,
          lastReviewedAt: new Date('2026-11-27T12:00:00Z'), // 1 day ago -> exp(-0.1) ~ 0.90
          masteryScore: 90,
        },
      ],
      0.7,
      now,
    );
    expect(results[0].id).toBe('t1');
    expect(results[0].needsReview).toBe(true);
    expect(results[1].needsReview).toBe(false);

    const series = buildForgettingCurveSeries(5, 10, 0.7);
    expect(series).toHaveLength(11);
  });
});
