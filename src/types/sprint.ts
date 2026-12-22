export type CycleStatus = "active" | "completed";
export type WeekStatus = "upcoming" | "active" | "reviewed" | "missed";

export interface CycleDto {
  id: number;
  title: string;
  goalTitle: string;
  goalLagTarget: string;
  goalLagCurrent: string;
  month1Milestone: string;
  month2Milestone: string;
  month3Milestone: string;
  startDate: string;
  status: CycleStatus;
  createdAt: string;
}

export interface WeekSummaryDto {
  id: number;
  cycleId: number;
  weekNumber: number;
  milestone: string;
  reviewNote: string;
  finalScore: number | null;
  status: WeekStatus;
  totalTactics: number;
  completedTactics: number;
  score: number; // 0..100
}

export interface TacticDto {
  id: number;
  weekId: number;
  title: string;
  dayOfWeek: number; // 0=Mon .. 6=Sun
  completed: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface JournalDto {
  id: number;
  cycleId: number;
  date: string; // YYYY-MM-DD
  content: string;
  updatedAt: string;
}

export interface AppStateResponse {
  configured: boolean;
  today: string; // YYYY-MM-DD (JST)
  todayDayOfWeek: number; // 0=Mon .. 6=Sun
  yesterday: string; // YYYY-MM-DD (JST)
  currentWeekNumber: number; // 1..12 based on calendar date
  cycleDayNumber: number; // 1-based day count from cycle.startDate
  cycle: CycleDto | null;
  weeks: WeekSummaryDto[];
  activeWeek: WeekSummaryDto | null;
  activeWeekTactics: TacticDto[];
  weekJournals: JournalDto[]; // 7 days for active week
  allJournals: JournalDto[]; // All journals in cycle (for reviewing missed past weeks)
  todayJournal: JournalDto | null;
  yesterdayJournal: JournalDto | null;
}
