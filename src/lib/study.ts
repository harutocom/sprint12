import type { StudyLogDto, StudySubjectDto } from "@/types/sprint";

export function formatMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  if (hours === 0) return `${minutes}分`;
  if (minutes === 0) return `${hours}時間`;
  return `${hours}時間${minutes}分`;
}

export function formatMinutesCompact(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe < 60) return `${safe}分`;
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h${minutes}m`;
}

export function formatTimerClock(elapsedSeconds: number): string {
  const safe = Math.max(0, Math.floor(elapsedSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export interface WeekStudyStats {
  totalMinutes: number;
  goalMinutes: number;
  rawScore: number;
  score: number; // clamped 0..100 for bar width
  bySubject: Map<number, number>;
}

export function computeWeekStudyStats(
  subjects: StudySubjectDto[],
  logs: StudyLogDto[],
  weekDates: string[],
): WeekStudyStats {
  const dateSet = new Set(weekDates);
  const activeSubjectIds = new Set(subjects.map((s) => s.id));
  const bySubject = new Map<number, number>();
  let totalMinutes = 0;

  for (const log of logs) {
    if (!dateSet.has(log.date)) continue;
    if (!activeSubjectIds.has(log.subjectId)) continue;
    totalMinutes += log.minutes;
    bySubject.set(log.subjectId, (bySubject.get(log.subjectId) ?? 0) + log.minutes);
  }

  const goalMinutes = subjects.reduce(
    (sum, s) => sum + Math.max(0, s.weeklyGoalMinutes),
    0,
  );
  const rawScore =
    goalMinutes > 0 ? Math.round((totalMinutes / goalMinutes) * 100) : 0;
  const score = Math.max(0, Math.min(100, rawScore));

  return { totalMinutes, goalMinutes, rawScore, score, bySubject };
}
