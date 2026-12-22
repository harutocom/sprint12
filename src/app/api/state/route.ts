import { asc, desc, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { cycles, journals, tactics, weeks } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";
import {
  addDays,
  computeScore,
  getCurrentWeekNumber,
  getCycleDayNumber,
  getDayOfWeek,
  getJstToday,
  getWeekDates,
} from "@/lib/dates";
import type {
  AppStateResponse,
  CycleDto,
  JournalDto,
  TacticDto,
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

  // Round-trip 1: Prefer active cycle ("active" < "completed"), fallback to most recent
  const [cycleRow] = await db
    .select()
    .from(cycles)
    .orderBy(asc(cycles.status), desc(cycles.createdAt))
    .limit(1);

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

    // Calendar-driven status: reviewed stays reviewed, otherwise derive from today's date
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
  };

  return NextResponse.json(response);
}
