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

// Обновляем память ученика по предмету после проведённого урока (формула Эббингауза)
export async function upsertStudentTopicReview(params: {
  studentId: string;
  subject: string;
  topicTitle?: string;
  scorePercent: number;
}): Promise<void> {
  const normalizedSubject = params.subject.trim();
  if (!normalizedSubject) return;

  const existing = await prisma.topicMastery.findFirst({
    where: {
      studentId: params.studentId,
      OR: [{ topicName: normalizedSubject }, { subject: normalizedSubject }],
    },
  });

  if (existing) {
    const nextStability = updateStabilityAfterReview(existing.stabilityDays, params.scorePercent);
    await prisma.topicMastery.update({
      where: { id: existing.id },
      data: {
        subject: normalizedSubject,
        topicName: normalizedSubject,
        stabilityDays: nextStability,
        lastReviewedAt: new Date(),
        masteryScore: Math.round((existing.masteryScore + params.scorePercent) / 2),
      },
    });
    return;
  }

  await prisma.topicMastery.create({
    data: {
      studentId: params.studentId,
      subject: normalizedSubject,
      topicName: normalizedSubject,
      stabilityDays: params.scorePercent >= 85 ? 5.0 : params.scorePercent >= 65 ? 3.5 : 2.5,
      lastReviewedAt: new Date(),
      masteryScore: params.scorePercent,
    },
  });
}
