export interface ScoringWeights {
  compactness: number;
  peak: number;
  gapPenalty: number;
  overloadPenalty: number;
}

export interface ScoredSlot {
  hour: number;
  timeLabel: string;
  score: number;
  isAvailable: boolean;
  isRecommended: boolean;
  breakdown: {
    compactness: number;
    peak: number;
    gapPenalty: number;
    overloadPenalty: number;
  };
  reasons: string[];
}

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  compactness: 0.4,
  peak: 0.25,
  gapPenalty: 0.25,
  overloadPenalty: 0.1,
};

function getPeakPreference(hour: number): number {
  if (hour >= 15 && hour <= 19) return 1.0;
  if ((hour >= 12 && hour <= 14) || hour === 20) return 0.7;
  return 0.4;
}

/**
 * Multi-criteria utility scoring for free lesson slots:
 * S(t) = w1 * compactness + w2 * peak - w3 * gapPenalty - w4 * overloadPenalty
 */
export function scoreDaySlots(params: {
  bookedHours: number[];
  workStartHour: number;
  workEndHour: number;
  maxDailyLessons: number;
  weights?: Partial<ScoringWeights>;
  allowedHours?: number[];
}): ScoredSlot[] {
  const { bookedHours, workStartHour, workEndHour, maxDailyLessons, allowedHours } = params;
  const w: ScoringWeights = { ...DEFAULT_SCORING_WEIGHTS, ...params.weights };
  const bookedSet = new Set(bookedHours);
  const currentLoad = bookedHours.length;
  const overloadRatio = maxDailyLessons > 0 ? Math.min(1, currentLoad / maxDailyLessons) : 1;

  const candidateHours =
    allowedHours ?? Array.from({ length: Math.max(0, workEndHour - workStartHour) }, (_, i) => workStartHour + i);

  const slots: ScoredSlot[] = [];

  for (const hour of candidateHours) {
    const timeLabel = `${String(hour).padStart(2, '0')}:00`;
    if (bookedSet.has(hour)) {
      slots.push({
        hour,
        timeLabel,
        score: 0,
        isAvailable: false,
        isRecommended: false,
        breakdown: { compactness: 0, peak: 0, gapPenalty: 0, overloadPenalty: 0 },
        reasons: ['Занято'],
      });
      continue;
    }

    const hasPrev = bookedSet.has(hour - 1);
    const hasNext = bookedSet.has(hour + 1);
    const isAdjacent = hasPrev || hasNext;

    const compactness = currentLoad === 0 ? 0.5 : isAdjacent ? 1.0 : 0.0;
    const peak = getPeakPreference(hour);

    // Check if adding this hour creates a 1-2h isolated gap from existing lessons
    let minDistance = Infinity;
    for (const b of bookedHours) {
      minDistance = Math.min(minDistance, Math.abs(b - hour));
    }
    const gapPenalty = currentLoad > 0 && !isAdjacent && minDistance >= 2 && minDistance <= 3 ? 1.0 : 0.0;
    const overloadPenalty = currentLoad >= maxDailyLessons ? 1.0 : overloadRatio * 0.5;

    const rawUtility =
      w.compactness * compactness +
      w.peak * peak -
      w.gapPenalty * gapPenalty -
      w.overloadPenalty * overloadPenalty;

    const minPossible = -(w.gapPenalty + w.overloadPenalty);
    const maxPossible = Math.max(0.01, w.compactness + w.peak);
    const normalized = Math.round(
      Math.max(0, Math.min(100, ((rawUtility - minPossible) / (maxPossible - minPossible)) * 100)),
    );

    const reasons: string[] = [];
    if (hasPrev && hasNext) reasons.push('Закрывает окно между уроками');
    else if (isAdjacent) reasons.push('Компактно рядом с другим уроком');
    if (peak >= 1.0) reasons.push('Пиковое время продуктивности');
    if (gapPenalty > 0) reasons.push('Образует окно в расписании');
    if (currentLoad >= maxDailyLessons) reasons.push('Превышение дневного лимита');
    if (reasons.length === 0) reasons.push('Стандартный свободный слот');

    slots.push({
      hour,
      timeLabel,
      score: normalized,
      isAvailable: true,
      isRecommended: false,
      breakdown: {
        compactness: Number(compactness.toFixed(2)),
        peak: Number(peak.toFixed(2)),
        gapPenalty: Number(gapPenalty.toFixed(2)),
        overloadPenalty: Number(overloadPenalty.toFixed(2)),
      },
      reasons,
    });
  }

  const maxAvailableScore = Math.max(...slots.filter((s) => s.isAvailable).map((s) => s.score), 0);
  for (const slot of slots) {
    if (slot.isAvailable && slot.score >= Math.max(70, maxAvailableScore - 5)) {
      slot.isRecommended = true;
    }
  }

  return slots;
}
