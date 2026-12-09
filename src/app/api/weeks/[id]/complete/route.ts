import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { cycles, tactics, weeks } from "@/db/schema";
import { ensureDbConfigured, parseIntId } from "@/lib/api-helpers";
import { computeScore } from "@/lib/dates";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const { id: rawId } = await context.params;
  const weekId = parseIntId(rawId);
  if (!weekId) {
    return NextResponse.json({ error: "Invalid week id" }, { status: 400 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    reviewNote?: string;
    goalLagCurrent?: string;
    carryOverTactics?: boolean;
    completeCycle?: boolean;
  };

  const db = getDb();
  const [targetWeek] = await db
    .select()
    .from(weeks)
    .where(eq(weeks.id, weekId))
    .limit(1);

  if (!targetWeek) {
    return NextResponse.json({ error: "Week not found" }, { status: 404 });
  }

  const weekTactics = await db
    .select()
    .from(tactics)
    .where(eq(tactics.weekId, weekId))
    .orderBy(asc(tactics.dayOfWeek), asc(tactics.sortOrder), asc(tactics.id));

  const total = weekTactics.length;
  const completedCount = weekTactics.filter((t) => t.completed).length;
  const finalScore = computeScore(completedCount, total);

  const [updatedWeek] = await db
    .update(weeks)
    .set({
      status: "reviewed",
      finalScore,
      ...(typeof body.reviewNote === "string"
        ? { reviewNote: body.reviewNote }
        : {}),
    })
    .where(eq(weeks.id, weekId))
    .returning();

  if (typeof body.goalLagCurrent === "string") {
    await db
      .update(cycles)
      .set({ goalLagCurrent: body.goalLagCurrent.trim() })
      .where(eq(cycles.id, targetWeek.cycleId));
  }

  const [nextWeek] = await db
    .select()
    .from(weeks)
    .where(
      and(
        eq(weeks.cycleId, targetWeek.cycleId),
        eq(weeks.weekNumber, targetWeek.weekNumber + 1),
      ),
    )
    .limit(1);

  if (nextWeek) {
    if (nextWeek.status === "upcoming") {
      await db
        .update(weeks)
        .set({ status: "active" })
        .where(eq(weeks.id, nextWeek.id));
    }

    if (body.carryOverTactics && weekTactics.length > 0) {
      await db.insert(tactics).values(
        weekTactics.map((t) => ({
          weekId: nextWeek.id,
          title: t.title,
          dayOfWeek: t.dayOfWeek,
          completed: false,
          sortOrder: t.sortOrder,
        })),
      );
    }
  } else if (body.completeCycle !== false) {
    await db
      .update(cycles)
      .set({ status: "completed" })
      .where(eq(cycles.id, targetWeek.cycleId));
  }

  return NextResponse.json({
    completedWeek: updatedWeek,
    nextWeekId: nextWeek?.id ?? null,
  });
}
