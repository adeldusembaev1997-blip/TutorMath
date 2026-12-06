import { prisma } from './prisma.js';
import { updateStabilityAfterReview } from '../math/forgettingCurve.js';

// Защита от IDOR: проверяем, что ученик привязан к этому репетитору (или ходил к нему на уроки)
export function studentBelongsToTutorWhere(tutorId: string) {
  return {
    OR: [{ tutorId }, { lessons: { some: { tutorId } } }],
  };
}

export async function tutorHasStudentAccess(tutorId: string, studentId: string): Promise<boolean> {
  const match = await prisma.studentProfile.findFirst({
    where: {
      id: studentId,
      ...studentBelongsToTutorWhere(tutorId),
    },
    select: { id: true },
  });
  return Boolean(match);
}

// Обновляем память ученика по теме после урока или проверки ДЗ (формула Эббингауза)
export async function upsertStudentTopicReview(params: {
  studentId: string;
  subject: string;
  topicTitle: string;
  scorePercent: number;
}): Promise<void> {
  const normalizedTitle = params.topicTitle.trim();
  if (!normalizedTitle) return;

  const topics = await prisma.topicMastery.findMany({
    where: { studentId: params.studentId },
  });

  const matched =
    topics.find(
      (t) =>
        normalizedTitle.toLowerCase().includes(t.topicName.split(':')[0].toLowerCase()) ||
        t.topicName.toLowerCase().includes(normalizedTitle.toLowerCase()),
    ) ?? topics.find((t) => t.subject === params.subject && normalizedTitle.toLowerCase().includes(t.subject.toLowerCase()));

  if (matched) {
    const nextStability = updateStabilityAfterReview(matched.stabilityDays, params.scorePercent);
    await prisma.topicMastery.update({
      where: { id: matched.id },
      data: {
        stabilityDays: nextStability,
        lastReviewedAt: new Date(),
        masteryScore: Math.round((matched.masteryScore + params.scorePercent) / 2),
      },
    });
    return;
  }

  await prisma.topicMastery.create({
    data: {
      studentId: params.studentId,
      subject: params.subject,
      topicName: normalizedTitle,
      stabilityDays: params.scorePercent >= 85 ? 5.0 : params.scorePercent >= 65 ? 3.5 : 2.5,
      lastReviewedAt: new Date(),
      masteryScore: params.scorePercent,
    },
  });
}
