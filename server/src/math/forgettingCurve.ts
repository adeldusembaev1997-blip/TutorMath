export interface TopicRetentionInput {
  id: string;
  topicName: string;
  subject: string;
  stabilityDays: number;
  lastReviewedAt: Date | string;
  masteryScore: number;
}

export interface TopicRetentionResult extends TopicRetentionInput {
  daysSinceReview: number;
  currentRetention: number;
  retentionPercent: number;
  needsReview: boolean;
  daysUntilThreshold: number;
}

/**
 * Кривая забывания Эббингауза: R(t) = exp(-t / S)
 * t — сколько дней прошло с повторения, S — прочность памяти по теме (в днях).
 */
export function calculateRetention(daysElapsed: number, stabilityDays: number): number {
  const safeDays = Math.max(0, daysElapsed);
  const safeStability = Math.max(0.5, stabilityDays);
  const r = Math.exp(-safeDays / safeStability);
  return Number(Math.max(0, Math.min(1, r)).toFixed(4));
}

/**
 * Пересчитываем прочность памяти S после урока или оценки за ДЗ.
 * Хорошая оценка (>=70%) растягивает память на больше дней, плохая — сжимает обратно.
 */
export function updateStabilityAfterReview(currentStability: number, scorePercent: number): number {
  const safeS = Math.max(1.0, currentStability);
  if (scorePercent >= 70) {
    const gainFactor = 1.25 + (scorePercent - 70) / 60;
    return Number(Math.min(60, safeS * gainFactor).toFixed(2));
  }
  return Number(Math.max(1.5, safeS * 0.75).toFixed(2));
}

/**
 * Builds points for plotting R(t) over a horizon of days.
 */
export function buildForgettingCurveSeries(
  stabilityDays: number,
  horizonDays = 21,
  threshold = 0.7,
) {
  const points: { day: number; dayLabel: string; retentionPct: number; thresholdPct: number }[] = [];
  const thresholdPct = Math.round(threshold * 100);

  for (let day = 0; day <= horizonDays; day++) {
    const retention = calculateRetention(day, stabilityDays);
    points.push({
      day,
      dayLabel: `Д+${day}`,
      retentionPct: Math.round(retention * 100),
      thresholdPct,
    });
  }
  return points;
}

/**
 * Evaluates all topics for a student against a retention threshold R_min.
 */
export function evaluateStudentTopics(
  topics: TopicRetentionInput[],
  threshold = 0.7,
  now = new Date(),
): TopicRetentionResult[] {
  const safeThreshold = Math.max(0.1, Math.min(0.95, threshold));

  return topics
    .map((topic) => {
      const reviewedDate = new Date(topic.lastReviewedAt);
      const diffMs = Math.max(0, now.getTime() - reviewedDate.getTime());
      const daysSinceReview = Number((diffMs / (1000 * 60 * 60 * 24)).toFixed(1));
      const currentRetention = calculateRetention(daysSinceReview, topic.stabilityDays);
      const retentionPercent = Math.round(currentRetention * 100);
      const needsReview = currentRetention < safeThreshold;

      // Solve exp(-t / S) = threshold  =>  t = -S * ln(threshold)
      const totalSafeDays = -topic.stabilityDays * Math.log(safeThreshold);
      const daysUntilThreshold = Number(Math.max(0, totalSafeDays - daysSinceReview).toFixed(1));

      return {
        ...topic,
        daysSinceReview,
        currentRetention,
        retentionPercent,
        needsReview,
        daysUntilThreshold,
      };
    })
    .sort((a, b) => a.currentRetention - b.currentRetention);
}
