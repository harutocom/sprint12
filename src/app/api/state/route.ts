import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import {
  cycles,
  habitLogs,
  habits,
  journals,
  studyLogs,
  studySubjects,
  tactics,
  tasks,
  userSettings,
  weeks,
} from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";
import {
  addDays,
  computeScore,
  getCurrentWeekNumber,
  getCycleDayNumber,
  getDayOfWeek,
  getJstToday,
  getMondayOfWeek,
  getWeekDates,
} from "@/lib/dates";
import { parseDaysOfWeek } from "@/lib/habits";
import type {
  AppStateResponse,
  CycleDto,
  HabitDto,
  HabitLogDto,
  JournalDto,
  StudyLogDto,
  StudySubjectDto,
  TacticDto,
  TaskDto,
  UserSettingsDto,
  WeekSummaryDto,
} from "@/types/sprint";

export const dynamic = "force-dynamic";

export async function GET() {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const db = getDb();
  const today = getJstToday();
  const todayDayOfWeek = getDayOfWeek(today);
  const yesterday = addDays(today, -1);

  const currentMonday = getMondayOfWeek(today);
  const calendarWeekDates = Array.from({ length: 7 }, (_, i) =>
    addDays(currentMonday, i),
  );
  const habitDates = Array.from(new Set([...calendarWeekDates, yesterday]));

  // Round-trip 1: Parallel fetch of cycle, settings, habits, habitLogs, tasks, and study data
  const [
    [cycleRow],
    [settingsRow],
    habitRows,
    habitLogRows,
    taskRows,
    studySubjectRows,
    studyLogRows,
    studyTotalRows,
  ] = await Promise.all([
    db
      .select()
      .from(cycles)
      .orderBy(asc(cycles.status), desc(cycles.createdAt))
      .limit(1),
    db.select().from(userSettings).orderBy(asc(userSettings.id)).limit(1),
    db
      .select()
      .from(habits)
      .where(eq(habits.active, true))
      .orderBy(asc(habits.sortOrder), asc(habits.id)),
    db
      .select()
      .from(habitLogs)
      .where(inArray(habitLogs.date, habitDates)),
    db.select().from(tasks).orderBy(asc(tasks.completed), asc(tasks.id)),
    db
      .select()
      .from(studySubjects)
      .where(eq(studySubjects.active, true))
      .orderBy(asc(studySubjects.sortOrder), asc(studySubjects.id)),
    db
      .select()
      .from(studyLogs)
      .orderBy(desc(studyLogs.date), desc(studyLogs.createdAt))
      .limit(80),
    db
      .select({
        subjectId: studyLogs.subjectId,
        totalMinutes: sql<number>`coalesce(sum(${studyLogs.minutes}), 0)::int`,
      })
      .from(studyLogs)
      .groupBy(studyLogs.subjectId),
  ]);

  const studyTotalsMap = new Map(
    studyTotalRows.map((r) => [r.subjectId, r.totalMinutes]),
  );

  const studySubjectDtos: StudySubjectDto[] = studySubjectRows.map((s) => ({
    id: s.id,
    title: s.title,
    weeklyGoalMinutes: s.weeklyGoalMinutes,
    nextNote: s.nextNote,
    sortOrder: s.sortOrder,
    active: s.active,
    totalMinutes: studyTotalsMap.get(s.id) ?? 0,
    createdAt: s.createdAt.toISOString(),
  }));

  const studyLogDtos: StudyLogDto[] = studyLogRows.map((l) => ({
    id: l.id,
    subjectId: l.subjectId,
    date: l.date,
    minutes: l.minutes,
    memo: l.memo,
    nextNote: l.nextNote,
    createdAt: l.createdAt.toISOString(),
  }));

  const settingsDto: UserSettingsDto = settingsRow
    ? {
        birthDate: settingsRow.birthDate,
        lifeExpectancyYears: settingsRow.lifeExpectancyYears,
        showSeconds: settingsRow.showSeconds,
      }
    : {
        birthDate: null,
        lifeExpectancyYears: 80,
        showSeconds: true,
      };

  const habitDtos: HabitDto[] = habitRows.map((h) => ({
    id: h.id,
    kind: h.kind,
    title: h.title,
    daysOfWeek: parseDaysOfWeek(h.daysOfWeek),
    sortOrder: h.sortOrder,
    active: h.active,
    createdAt: h.createdAt.toISOString(),
  }));

  const habitLogDtos: HabitLogDto[] = habitLogRows.map((l) => ({
    id: l.id,
    habitId: l.habitId,
    date: l.date,
    completed: l.completed,
    updatedAt: l.updatedAt.toISOString(),
  }));

  // Keep all incomplete tasks + latest 40 completed tasks
  const incompleteTasks = taskRows.filter((t) => !t.completed);
  const completedTasks = taskRows
    .filter((t) => t.completed)
    .sort(
      (a, b) =>
        (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0),
    )
    .slice(0, 40);

  const taskDtos: TaskDto[] = [...incompleteTasks, ...completedTasks].map(
    (t) => ({
      id: t.id,
      title: t.title,
      priority: t.priority,
      dueDate: t.dueDate,
      dueHour: t.dueHour,
      repeatRule: t.repeatRule,
      remindOffsetHours: t.remindOffsetHours,
      remindedAt: t.remindedAt ? t.remindedAt.toISOString() : null,
      completed: t.completed,
      completedAt: t.completedAt ? t.completedAt.toISOString() : null,
      createdAt: t.createdAt.toISOString(),
    }),
  );

  if (!cycleRow) {
    const empty: AppStateResponse = {
      configured: true,
      today,
      todayDayOfWeek,
      yesterday,
      currentWeekNumber: 1,
      cycleDayNumber: 1,
      cycle: null,
      weeks: [],
      activeWeek: null,
      activeWeekTactics: [],
      weekJournals: [],
      allJournals: [],
      todayJournal: null,
      yesterdayJournal: null,
      settings: settingsDto,
      habits: habitDtos,
      habitLogs: habitLogDtos,
      tasks: taskDtos,
      studySubjects: studySubjectDtos,
      studyLogs: studyLogDtos,
    };
    return NextResponse.json(empty);
  }

  // Round-trip 2: Fetch weeks and cycle journals in parallel
  const [weekRows, cycleJournals] = await Promise.all([
    db
      .select()
      .from(weeks)
      .where(eq(weeks.cycleId, cycleRow.id))
      .orderBy(asc(weeks.weekNumber)),
    db
      .select()
      .from(journals)
      .where(eq(journals.cycleId, cycleRow.id))
      .orderBy(asc(journals.date)),
  ]);

  // Round-trip 3: Fetch tactics for the cycle's weeks
  const weekIds = weekRows.map((w) => w.id);
  const allTactics =
    weekIds.length > 0
      ? await db
          .select()
          .from(tactics)
          .where(inArray(tactics.weekId, weekIds))
          .orderBy(
            asc(tactics.dayOfWeek),
            asc(tactics.sortOrder),
            asc(tactics.id),
          )
      : [];

  const tacticsByWeek = new Map<number, typeof allTactics>();
  for (const t of allTactics) {
    const list = tacticsByWeek.get(t.weekId) ?? [];
    list.push(t);
    tacticsByWeek.set(t.weekId, list);
  }

  const currentWeekNumber = getCurrentWeekNumber(cycleRow.startDate, today);
  const cycleDayNumber = getCycleDayNumber(cycleRow.startDate, today);

  const weekSummaries: WeekSummaryDto[] = weekRows.map((w) => {
    const wt = tacticsByWeek.get(w.id) ?? [];
    const totalTactics = wt.length;
    const completedTactics = wt.filter((t) => t.completed).length;
    const score =
      w.status === "reviewed" && w.finalScore !== null
        ? w.finalScore
        : computeScore(completedTactics, totalTactics);

    const status: WeekSummaryDto["status"] =
      w.status === "reviewed"
        ? "reviewed"
        : w.weekNumber === currentWeekNumber
          ? "active"
          : w.weekNumber < currentWeekNumber
            ? "missed"
            : "upcoming";

    return {
      id: w.id,
      cycleId: w.cycleId,
      weekNumber: w.weekNumber,
      milestone: w.milestone,
      reviewNote: w.reviewNote,
      finalScore: w.finalScore,
      status,
      totalTactics,
      completedTactics,
      score,
    };
  });

  const activeWeek =
    weekSummaries.find((w) => w.weekNumber === currentWeekNumber) ??
    weekSummaries[weekSummaries.length - 1] ??
    null;

  const activeWeekTactics: TacticDto[] = activeWeek
    ? (tacticsByWeek.get(activeWeek.id) ?? []).map((t) => ({
        id: t.id,
        weekId: t.weekId,
        title: t.title,
        dayOfWeek: t.dayOfWeek,
        completed: t.completed,
        sortOrder: t.sortOrder,
        createdAt: t.createdAt.toISOString(),
      }))
    : [];

  const journalDtos: JournalDto[] = cycleJournals.map((j) => ({
    id: j.id,
    cycleId: j.cycleId,
    date: j.date,
    content: j.content,
    updatedAt: j.updatedAt.toISOString(),
  }));

  const weekDateSet = activeWeek
    ? new Set(getWeekDates(cycleRow.startDate, activeWeek.weekNumber))
    : new Set<string>();

  const weekJournals = journalDtos.filter((j) => weekDateSet.has(j.date));
  const todayJournal = journalDtos.find((j) => j.date === today) ?? null;
  const yesterdayJournal =
    journalDtos.find((j) => j.date === yesterday) ?? null;

  const cycleDto: CycleDto = {
    id: cycleRow.id,
    title: cycleRow.title,
    goalTitle: cycleRow.goalTitle,
    goalLagTarget: cycleRow.goalLagTarget,
    goalLagCurrent: cycleRow.goalLagCurrent,
    month1Milestone: cycleRow.month1Milestone,
    month2Milestone: cycleRow.month2Milestone,
    month3Milestone: cycleRow.month3Milestone,
    startDate: cycleRow.startDate,
    status: cycleRow.status,
    createdAt: cycleRow.createdAt.toISOString(),
  };

  const response: AppStateResponse = {
    configured: true,
    today,
    todayDayOfWeek,
    yesterday,
    currentWeekNumber,
    cycleDayNumber,
    cycle: cycleDto,
    weeks: weekSummaries,
    activeWeek,
    activeWeekTactics,
    weekJournals,
    allJournals: journalDtos,
    todayJournal,
    yesterdayJournal,
    settings: settingsDto,
    habits: habitDtos,
    habitLogs: habitLogDtos,
    tasks: taskDtos,
    studySubjects: studySubjectDtos,
    studyLogs: studyLogDtos,
  };

  return NextResponse.json(response);
}
