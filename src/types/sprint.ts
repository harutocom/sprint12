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

export type HabitKind = "morning" | "evening" | "training";

export interface UserSettingsDto {
  birthDate: string | null; // YYYY-MM-DD
  lifeExpectancyYears: number;
  showSeconds: boolean;
}

export interface HabitDto {
  id: number;
  kind: HabitKind;
  title: string;
  daysOfWeek: number[]; // 0=Mon .. 6=Sun
  sortOrder: number;
  active: boolean;
  createdAt: string;
}

export interface HabitLogDto {
  id: number;
  habitId: number;
  date: string; // YYYY-MM-DD
  completed: boolean;
  updatedAt: string;
}

export interface WeeklyHabitSummary {
  weekStart: string; // YYYY-MM-DD (Mon)
  weekEnd: string; // YYYY-MM-DD (Sun)
  label: string; // e.g. "12/22〜"
  routineCompleted: number;
  routineTotal: number;
  routineScore: number;
  trainingCompleted: number;
  trainingTotal: number;
  trainingScore: number;
}

export interface HabitTotalCount {
  habitId: number;
  title: string;
  kind: HabitKind;
  completedCount: number;
}

export interface HabitHistoryResponse {
  weeks: WeeklyHabitSummary[];
  totals: HabitTotalCount[];
}

export type TaskPriority = "high" | "medium" | "low";
export type TaskRepeatRule = "none" | "daily" | "weekly" | "monthly";

export interface TaskDto {
  id: number;
  title: string;
  priority: TaskPriority;
  dueDate: string | null; // YYYY-MM-DD
  dueHour: number | null; // 0..23
  repeatRule: TaskRepeatRule;
  remindOffsetHours: number | null; // null=off, 0/1/3/24
  remindedAt: string | null;
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
}

export interface StudySubjectDto {
  id: number;
  title: string;
  weeklyGoalMinutes: number;
  nextNote: string;
  sortOrder: number;
  active: boolean;
  totalMinutes: number;
  createdAt: string;
}

export interface StudyLogDto {
  id: number;
  subjectId: number;
  date: string; // YYYY-MM-DD (JST)
  minutes: number;
  memo: string;
  nextNote: string;
  createdAt: string;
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
  settings: UserSettingsDto;
  habits: HabitDto[];
  habitLogs: HabitLogDto[]; // Current Mon..Sun + yesterday
  tasks: TaskDto[];
  studySubjects: StudySubjectDto[];
  studyLogs: StudyLogDto[];
}
