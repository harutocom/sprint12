import { computeScore, getWeekDates } from "@/lib/dates";
import type {
  AppStateResponse,
  HabitDto,
  HabitLogDto,
  JournalDto,
  TacticDto,
  TaskDto,
  TaskPriority,
} from "@/types/sprint";

export const STATE_CACHE_KEY = "sprint12:state:v6";

export function readStateCache(): AppStateResponse | null {
  try {
    const raw = window.localStorage.getItem(STATE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppStateResponse;
    if (!parsed || typeof parsed.configured !== "boolean") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeStateCache(data: AppStateResponse | null) {
  try {
    if (!data) {
      window.localStorage.removeItem(STATE_CACHE_KEY);
      return;
    }
    window.localStorage.setItem(STATE_CACHE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function sortTactics(list: TacticDto[]): TacticDto[] {
  return [...list].sort(
    (a, b) =>
      a.dayOfWeek - b.dayOfWeek || a.sortOrder - b.sortOrder || a.id - b.id,
  );
}

export function recalcActiveWeek(
  prev: AppStateResponse,
  nextTactics: TacticDto[],
): AppStateResponse {
  if (!prev.activeWeek) return prev;
  const completedCount = nextTactics.filter((t) => t.completed).length;
  const totalCount = nextTactics.length;
  const nextScore = computeScore(completedCount, totalCount);
  const nextState: AppStateResponse = {
    ...prev,
    activeWeekTactics: nextTactics,
    activeWeek: {
      ...prev.activeWeek,
      completedTactics: completedCount,
      totalTactics: totalCount,
      score: nextScore,
    },
    weeks: prev.weeks.map((w) =>
      w.id === prev.activeWeek?.id
        ? {
            ...w,
            completedTactics: completedCount,
            totalTactics: totalCount,
            score: nextScore,
          }
        : w,
    ),
  };
  writeStateCache(nextState);
  return nextState;
}

export function applyJournalLocally(
  prev: AppStateResponse,
  date: string,
  content: string,
  savedJournal?: JournalDto,
): AppStateResponse {
  if (!prev.cycle) return prev;
  const entry: JournalDto = savedJournal ?? {
    id:
      prev.allJournals.find((j) => j.date === date)?.id ??
      -Math.floor(Date.now() % 1_000_000_000),
    cycleId: prev.cycle.id,
    date,
    content,
    updatedAt: new Date().toISOString(),
  };

  const exists = prev.allJournals.some((j) => j.date === date);
  const nextAllJournals = (
    exists
      ? prev.allJournals.map((j) => (j.date === date ? entry : j))
      : [...prev.allJournals, entry]
  ).sort((a, b) => a.date.localeCompare(b.date));

  const weekDateSet = prev.activeWeek
    ? new Set(getWeekDates(prev.cycle.startDate, prev.activeWeek.weekNumber))
    : new Set<string>();

  const nextState: AppStateResponse = {
    ...prev,
    allJournals: nextAllJournals,
    weekJournals: nextAllJournals.filter((j) => weekDateSet.has(j.date)),
    todayJournal: date === prev.today ? entry : prev.todayJournal,
    yesterdayJournal: date === prev.yesterday ? entry : prev.yesterdayJournal,
  };
  writeStateCache(nextState);
  return nextState;
}

export function restoreJournalLocally(
  prev: AppStateResponse,
  date: string,
  previousEntry: JournalDto | undefined,
): AppStateResponse {
  if (!prev.cycle) return prev;
  const nextAllJournals = previousEntry
    ? prev.allJournals
        .map((j) => (j.date === date ? previousEntry : j))
        .concat(
          prev.allJournals.some((j) => j.date === date) ? [] : [previousEntry],
        )
        .sort((a, b) => a.date.localeCompare(b.date))
    : prev.allJournals.filter((j) => j.date !== date);

  const weekDateSet = prev.activeWeek
    ? new Set(getWeekDates(prev.cycle.startDate, prev.activeWeek.weekNumber))
    : new Set<string>();

  const nextState: AppStateResponse = {
    ...prev,
    allJournals: nextAllJournals,
    weekJournals: nextAllJournals.filter((j) => weekDateSet.has(j.date)),
    todayJournal:
      date === prev.today ? (previousEntry ?? null) : prev.todayJournal,
    yesterdayJournal:
      date === prev.yesterday ? (previousEntry ?? null) : prev.yesterdayJournal,
  };
  writeStateCache(nextState);
  return nextState;
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export function sortTasks(list: TaskDto[]): TaskDto[] {
  return [...list].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (a.priority !== b.priority) {
      return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    }
    const aDue = a.dueDate ?? "9999-99-99";
    const bDue = b.dueDate ?? "9999-99-99";
    if (aDue !== bDue) return aDue.localeCompare(bDue);
    const aHour = a.dueHour ?? 99;
    const bHour = b.dueHour ?? 99;
    if (aHour !== bHour) return aHour - bHour;
    return a.id - b.id;
  });
}

export function sortHabits(list: HabitDto[]): HabitDto[] {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
}

export function toggleHabitLogLocally(
  prev: AppStateResponse,
  habitId: number,
  date: string,
  completed: boolean,
  savedLog?: HabitLogDto,
): AppStateResponse {
  const existingIdx = prev.habitLogs.findIndex(
    (l) => l.habitId === habitId && l.date === date,
  );
  const entry: HabitLogDto = savedLog ?? {
    id:
      existingIdx >= 0
        ? prev.habitLogs[existingIdx].id
        : -Math.floor(Date.now() % 1_000_000_000),
    habitId,
    date,
    completed,
    updatedAt: new Date().toISOString(),
  };

  const nextLogs =
    existingIdx >= 0
      ? prev.habitLogs.map((l, idx) => (idx === existingIdx ? entry : l))
      : [...prev.habitLogs, entry];

  const nextState: AppStateResponse = {
    ...prev,
    habitLogs: nextLogs,
  };
  writeStateCache(nextState);
  return nextState;
}
