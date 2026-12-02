import { prisma } from './prisma.js';

export type WeekdayKey = '0' | '1' | '2' | '3' | '4' | '5' | '6';

export interface WeeklyDayConfig {
  enabled: boolean;
  start: number;
  end: number;
}

export type WeeklySchedule = Record<WeekdayKey, WeeklyDayConfig>;

export interface BlockedSlot {
  id: string;
  date: string; // YYYY-MM-DD
  allDay: boolean;
  startHour: number;
  endHour: number;
  reason?: string;
}

// Tutor schedule hours operate in UTC+3 (Moscow) by default so calendar picker and UI match cleanly.
export const TUTOR_UTC_OFFSET_MS = 3 * 60 * 60 * 1000;

export const DEFAULT_WEEKLY_SCHEDULE: WeeklySchedule = {
  '1': { enabled: true, start: 10, end: 20 },
  '2': { enabled: true, start: 10, end: 20 },
  '3': { enabled: true, start: 10, end: 20 },
  '4': { enabled: true, start: 10, end: 20 },
  '5': { enabled: true, start: 10, end: 20 },
  '6': { enabled: true, start: 11, end: 16 },
  '0': { enabled: false, start: 10, end: 16 },
};

export function parseWeeklySchedule(
  raw?: string | null,
  fallbackStart = 10,
  fallbackEnd = 20,
): WeeklySchedule {
  if (raw && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as Partial<WeeklySchedule>;
      const result = { ...DEFAULT_WEEKLY_SCHEDULE };
      (['0', '1', '2', '3', '4', '5', '6'] as WeekdayKey[]).forEach((k) => {
        const entry = parsed[k];
        if (entry && typeof entry.enabled === 'boolean') {
          result[k] = {
            enabled: entry.enabled,
            start: Math.max(7, Math.min(22, Number(entry.start) || fallbackStart)),
            end: Math.max(8, Math.min(23, Number(entry.end) || fallbackEnd)),
          };
        }
      });
      return result;
    } catch {
      // fall through to defaults
    }
  }
  const base = { ...DEFAULT_WEEKLY_SCHEDULE };
  (['1', '2', '3', '4', '5'] as WeekdayKey[]).forEach((k) => {
    base[k] = { enabled: true, start: fallbackStart, end: fallbackEnd };
  });
  return base;
}

export function parseBlockedSlots(raw?: string | null): BlockedSlot[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (b): b is BlockedSlot =>
        Boolean(b && typeof b.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.date)),
    );
  } catch {
    return [];
  }
}

export function localDateTimeToUtc(dateStr: string, hour: number, minute = 0): Date {
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return new Date(`${dateStr}T${hh}:${mm}:00+03:00`);
}

export function getDayRangeUtc(dateStr: string): { dayStart: Date; dayEnd: Date } {
  return {
    dayStart: new Date(`${dateStr}T00:00:00.000+03:00`),
    dayEnd: new Date(`${dateStr}T23:59:59.999+03:00`),
  };
}

export function getTutorLocalInfo(date: Date): {
  dateStr: string;
  hour: number;
  minute: number;
  weekday: WeekdayKey;
} {
  const shifted = new Date(date.getTime() + TUTOR_UTC_OFFSET_MS);
  return {
    dateStr: shifted.toISOString().slice(0, 10),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    weekday: String(shifted.getUTCDay()) as WeekdayKey,
  };
}

export function getMskWeekMonday(date: Date): { key: string; minDate: number } {
  const shifted = new Date(date.getTime() + TUTOR_UTC_OFFSET_MS);
  const day = shifted.getUTCDay() || 7;
  const monday = new Date(shifted);
  monday.setUTCDate(shifted.getUTCDate() - day + 1);
  monday.setUTCHours(0, 0, 0, 0);
  return {
    key: monday.toISOString().slice(5, 10),
    minDate: monday.getTime(),
  };
}

export function getWeekdayForDateStr(dateStr: string): WeekdayKey {
  const d = new Date(`${dateStr}T12:00:00+03:00`);
  return getTutorLocalInfo(d).weekday;
}

export function getDayScheduleHours(params: {
  dateStr: string;
  weeklySchedule: WeeklySchedule;
  blockedSlots: BlockedSlot[];
}): { isWorkingDay: boolean; openHours: number[]; blockedHours: number[]; windowStart: number; windowEnd: number } {
  const weekday = getWeekdayForDateStr(params.dateStr);
  const dayCfg = params.weeklySchedule[weekday];
  const dayBlocks = params.blockedSlots.filter((b) => b.date === params.dateStr);

  if (!dayCfg.enabled || dayBlocks.some((b) => b.allDay)) {
    return { isWorkingDay: false, openHours: [], blockedHours: [], windowStart: 0, windowEnd: 0 };
  }

  const blockedHourSet = new Set<number>();
  for (const b of dayBlocks) {
    for (let h = b.startHour; h < b.endHour; h++) {
      blockedHourSet.add(h);
    }
  }

  const openHours: number[] = [];
  for (let h = dayCfg.start; h < dayCfg.end; h++) {
    if (!blockedHourSet.has(h)) {
      openHours.push(h);
    }
  }

  return {
    isWorkingDay: openHours.length > 0,
    openHours,
    blockedHours: Array.from(blockedHourSet),
    windowStart: dayCfg.start,
    windowEnd: dayCfg.end,
  };
}

export function hasIntervalOverlap(
  lessons: { startTime: Date; durationMin: number }[],
  candidateStart: Date,
  candidateDurationMin: number,
): boolean {
  const cStart = candidateStart.getTime();
  const cEnd = cStart + candidateDurationMin * 60 * 1000;
  return lessons.some((l) => {
    const lStart = l.startTime.getTime();
    const lEnd = lStart + l.durationMin * 60 * 1000;
    return cStart < lEnd && lStart < cEnd;
  });
}

export function computeOccupiedHoursOnDate(
  lessons: { startTime: Date; durationMin: number }[],
  dateStr: string,
): number[] {
  const occupied = new Set<number>();
  for (let h = 7; h <= 22; h++) {
    const hStart = localDateTimeToUtc(dateStr, h);
    if (hasIntervalOverlap(lessons, hStart, 60)) {
      occupied.add(h);
    }
  }
  return Array.from(occupied);
}

export function computeRequestExpiresAt(startTime: Date, leadHours: number): Date {
  const now = Date.now();
  const twentyFourHours = now + 24 * 60 * 60 * 1000;
  const beforeLesson = startTime.getTime() - Math.max(0.5, leadHours) * 60 * 60 * 1000;
  const chosen = Math.min(twentyFourHours, beforeLesson);
  // Ensure at least 15 minutes if lesson starts very soon, capped strictly before startTime
  const minWindow = Math.min(startTime.getTime() - 10 * 60 * 1000, now + 15 * 60 * 1000);
  return new Date(Math.max(chosen, minWindow));
}

export async function expireOverdueRequests(tutorId?: string): Promise<number> {
  const now = new Date();
  const res = await prisma.lesson.updateMany({
    where: {
      ...(tutorId ? { tutorId } : {}),
      status: 'REQUESTED',
      requestExpiresAt: { lt: now },
    },
    data: {
      status: 'EXPIRED',
      tutorResponse: 'Срок подтверждения заявки истёк автоматически',
    },
  });
  return res.count;
}
