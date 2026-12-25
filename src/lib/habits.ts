import { computeScore, getDayOfWeek } from "@/lib/dates";
import type { HabitDto, HabitLogDto } from "@/types/sprint";

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

export function parseDaysOfWeek(raw: string | null | undefined): number[] {
  if (!raw) return ALL_DAYS;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return ALL_DAYS;
    const valid = Array.from(
      new Set(
        parsed.filter(
          (d): d is number =>
            typeof d === "number" && Number.isInteger(d) && d >= 0 && d <= 6,
        ),
      ),
    ).sort((a, b) => a - b);
    return valid;
  } catch {
    return ALL_DAYS;
  }
}

export function normalizeDaysInput(raw: unknown): number[] {
  if (!Array.isArray(raw)) return ALL_DAYS;
  return Array.from(
    new Set(
      raw.filter(
        (d): d is number =>
          typeof d === "number" && Number.isInteger(d) && d >= 0 && d <= 6,
      ),
    ),
  ).sort((a, b) => a - b);
}

export function isHabitScheduledOnDay(habit: HabitDto, dow: number): boolean {
  if (habit.kind !== "training") return true;
  return habit.daysOfWeek.includes(dow);
}

export function isHabitCompleted(
  logs: HabitLogDto[],
  habitId: number,
  date: string,
): boolean {
  return logs.some((l) => l.habitId === habitId && l.date === date && l.completed);
}

export function computeDayRoutineStats(
  habits: HabitDto[],
  logs: HabitLogDto[],
  date: string,
): { completed: number; total: number; score: number } {
  const routines = habits.filter(
    (h) => h.active && (h.kind === "morning" || h.kind === "evening"),
  );
  const total = routines.length;
  const completed = routines.filter((h) =>
    isHabitCompleted(logs, h.id, date),
  ).length;
  return { completed, total, score: computeScore(completed, total) };
}

export function computeWeekTrainingStats(
  habits: HabitDto[],
  logs: HabitLogDto[],
  weekDates: string[],
): { completed: number; total: number; score: number } {
  const trainings = habits.filter((h) => h.active && h.kind === "training");
  let total = 0;
  let completed = 0;
  for (const date of weekDates) {
    const dow = getDayOfWeek(date);
    for (const h of trainings) {
      if (!isHabitScheduledOnDay(h, dow)) continue;
      total += 1;
      if (isHabitCompleted(logs, h.id, date)) completed += 1;
    }
  }
  return { completed, total, score: computeScore(completed, total) };
}
