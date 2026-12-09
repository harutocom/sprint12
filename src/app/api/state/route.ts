import { asc, desc, eq, inArray, and } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { cycles, journals, tactics, weeks } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";
import {
  computeScore,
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

  // Prefer active cycle, otherwise fallback to most recent cycle
  const [activeCycle] = await db
    .select()
    .from(cycles)
    .where(eq(cycles.status, "active"))
    .orderBy(desc(cycles.createdAt))
    .limit(1);

  const cycleRow =
    activeCycle ??
    (
      await db
        .select()
        .from(cycles)
        .orderBy(desc(cycles.createdAt))
        .limit(1)
    )[0];

  if (!cycleRow) {
    const empty: AppStateResponse = {
      configured: true,
      today,
      todayDayOfWeek,
      cycle: null,
      weeks: [],
      activeWeek: null,
      activeWeekTactics: [],
      weekJournals: [],
      todayJournal: null,
    };
    return NextResponse.json(empty);
  }

  const weekRows = await db
    .select()
    .from(weeks)
    .where(eq(weeks.cycleId, cycleRow.id))
    .orderBy(asc(weeks.weekNumber));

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

  const weekSummaries: WeekSummaryDto[] = weekRows.map((w) => {
    const wt = tacticsByWeek.get(w.id) ?? [];
    const totalTactics = wt.length;
    const completedTactics = wt.filter((t) => t.completed).length;
    const score =
      w.status === "reviewed" && w.finalScore !== null
        ? w.finalScore
        : computeScore(completedTactics, totalTactics);
    return {
      id: w.id,
      cycleId: w.cycleId,
      weekNumber: w.weekNumber,
      milestone: w.milestone,
      reviewNote: w.reviewNote,
      finalScore: w.finalScore,
      status: w.status,
      totalTactics,
      completedTactics,
      score,
    };
  });

  const activeWeek =
    weekSummaries.find((w) => w.status === "active") ??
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

  let weekJournals: JournalDto[] = [];
  if (activeWeek) {
    const dates = getWeekDates(cycleRow.startDate, activeWeek.weekNumber);
    const rows = await db
      .select()
      .from(journals)
      .where(
        and(eq(journals.cycleId, cycleRow.id), inArray(journals.date, dates)),
      )
      .orderBy(asc(journals.date));
    weekJournals = rows.map((j) => ({
      id: j.id,
      cycleId: j.cycleId,
      date: j.date,
      content: j.content,
      updatedAt: j.updatedAt.toISOString(),
    }));
  }

  let todayJournal = weekJournals.find((j) => j.date === today) ?? null;
  if (!todayJournal) {
    const [tj] = await db
      .select()
      .from(journals)
      .where(and(eq(journals.cycleId, cycleRow.id), eq(journals.date, today)))
      .limit(1);
    if (tj) {
      todayJournal = {
        id: tj.id,
        cycleId: tj.cycleId,
        date: tj.date,
        content: tj.content,
        updatedAt: tj.updatedAt.toISOString(),
      };
    }
  }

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
    cycle: cycleDto,
    weeks: weekSummaries,
    activeWeek,
    activeWeekTactics,
    weekJournals,
    todayJournal,
  };

  return NextResponse.json(response);
}
