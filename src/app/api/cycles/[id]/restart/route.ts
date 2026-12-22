import { and, eq, gt } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { cycles, weeks } from "@/db/schema";
import { ensureDbConfigured, parseIntId } from "@/lib/api-helpers";
import { getJstToday } from "@/lib/dates";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const { id: rawId } = await context.params;
  const cycleId = parseIntId(rawId);
  if (!cycleId) {
    return NextResponse.json({ error: "Invalid cycle id" }, { status: 400 });
  }

  const db = getDb();
  const today = getJstToday();

  const [updatedCycle] = await db
    .update(cycles)
    .set({
      startDate: today,
      status: "active",
    })
    .where(eq(cycles.id, cycleId))
    .returning();

  if (!updatedCycle) {
    return NextResponse.json({ error: "Cycle not found" }, { status: 404 });
  }

  // Reset week statuses so W01 is active and W02..W12 are upcoming.
  // Goal, Month 1-3 milestones, week milestones, and existing journals are preserved.
  await Promise.all([
    db
      .update(weeks)
      .set({ status: "active", finalScore: null })
      .where(and(eq(weeks.cycleId, cycleId), eq(weeks.weekNumber, 1))),
    db
      .update(weeks)
      .set({ status: "upcoming", finalScore: null })
      .where(and(eq(weeks.cycleId, cycleId), gt(weeks.weekNumber, 1))),
  ]);

  return NextResponse.json({ cycle: updatedCycle });
}
