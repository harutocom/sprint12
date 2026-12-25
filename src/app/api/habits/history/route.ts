import { asc, eq, gte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { habitLogs, habits } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";
import {
  addDays,
  computeScore,
  getDayOfWeek,
  getJstToday,
  getMondayOfWeek,
} from "@/lib/dates";
import { isHabitScheduledOnDay, parseDaysOfWeek } from "@/lib/habits";
import type {
  HabitDto,
  HabitHistoryResponse,
  HabitTotalCount,
  WeeklyHabitSummary,
} from "@/types/sprint";

export const dynamic = "force-dynamic";

export async function GET() {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const db = getDb();
  const today = getJstToday();
  const thisMonday = getMondayOfWeek(today);
  const earliestMonday = addDays(thisMonday, -21); // 4 weeks including current week

  const [habitRows, recentLogs, completedLogsAll] = await Promise.all([
    db.select().from(habits).orderBy(asc(habits.sortOrder), asc(habits.id)),
    db
      .select()
      .from(habitLogs)
      .where(gte(habitLogs.date, earliestMonday)),
    db
      .select({ habitId: habitLogs.habitId })
      .from(habitLogs)
      .where(eq(habitLogs.completed, true)),
  ]);

  const activeHabits: HabitDto[] = habitRows
    .filter((h) => h.active)
    .map((h) => ({
      id: h.id,
      kind: h.kind,
      title: h.title,
      daysOfWeek: parseDaysOfWeek(h.daysOfWeek),
      sortOrder: h.sortOrder,
      active: h.active,
      createdAt: h.createdAt.toISOString(),
    }));

  const completedSet = new Set(
    recentLogs.filter((l) => l.completed).map((l) => `${l.habitId}:${l.date}`),
  );

  const routines = activeHabits.filter(
    (h) => h.kind === "morning" || h.kind === "evening",
  );
  const trainings = activeHabits.filter((h) => h.kind === "training");

  const weeks: WeeklyHabitSummary[] = [];
  for (let w = 0; w < 4; w += 1) {
    const weekStart = addDays(thisMonday, -w * 7);
    const weekEnd = addDays(weekStart, 6);
    const [, sm, sd] = weekStart.split("-").map(Number);

    let routineTotal = 0;
    let routineCompleted = 0;
    let trainingTotal = 0;
    let trainingCompleted = 0;

    for (let d = 0; d < 7; d += 1) {
      const dateStr = addDays(weekStart, d);
      if (dateStr > today) continue; // Only count up through today for the current week
      const dow = getDayOfWeek(dateStr);

      for (const h of routines) {
        routineTotal += 1;
        if (completedSet.has(`${h.id}:${dateStr}`)) routineCompleted += 1;
      }

      for (const h of trainings) {
        if (!isHabitScheduledOnDay(h, dow)) continue;
        trainingTotal += 1;
        if (completedSet.has(`${h.id}:${dateStr}`)) trainingCompleted += 1;
      }
    }

    weeks.push({
      weekStart,
      weekEnd,
      label: w === 0 ? "今週" : `${sm}/${sd}〜`,
      routineCompleted,
      routineTotal,
      routineScore: computeScore(routineCompleted, routineTotal),
      trainingCompleted,
      trainingTotal,
      trainingScore: computeScore(trainingCompleted, trainingTotal),
    });
  }

  const countMap = new Map<number, number>();
  for (const row of completedLogsAll) {
    countMap.set(row.habitId, (countMap.get(row.habitId) ?? 0) + 1);
  }

  const totals: HabitTotalCount[] = activeHabits.map((h) => ({
    habitId: h.id,
    title: h.title,
    kind: h.kind,
    completedCount: countMap.get(h.id) ?? 0,
  }));

  const response: HabitHistoryResponse = { weeks, totals };
  return NextResponse.json(response);
}
