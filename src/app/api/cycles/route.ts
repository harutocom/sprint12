import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { cycles, weeks } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";
import { getJstToday, getMondayOfWeek } from "@/lib/dates";

export async function POST(request: Request) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const body = (await request.json()) as {
    title?: string;
    goalTitle?: string;
    goalLagTarget?: string;
    goalLagCurrent?: string;
    month1Milestone?: string;
    month2Milestone?: string;
    month3Milestone?: string;
    startDate?: string;
    milestones?: string[];
  };

  const title = body.title?.trim();
  const goalTitle = body.goalTitle?.trim();
  const goalLagTarget = body.goalLagTarget?.trim() ?? "";

  if (!title || !goalTitle) {
    return NextResponse.json(
      { error: "title and goalTitle are required" },
      { status: 400 },
    );
  }

  const startDate =
    body.startDate && /^\d{4}-\d{2}-\d{2}$/.test(body.startDate)
      ? body.startDate
      : getMondayOfWeek(getJstToday());

  const db = getDb();

  // Complete any existing active cycle before creating a new one
  await db
    .update(cycles)
    .set({ status: "completed" })
    .where(eq(cycles.status, "active"));

  const [createdCycle] = await db
    .insert(cycles)
    .values({
      title,
      goalTitle,
      goalLagTarget,
      goalLagCurrent: body.goalLagCurrent?.trim() ?? "",
      month1Milestone: body.month1Milestone?.trim() ?? "",
      month2Milestone: body.month2Milestone?.trim() ?? "",
      month3Milestone: body.month3Milestone?.trim() ?? "",
      startDate,
      status: "active",
    })
    .returning();

  const weekRows = Array.from({ length: 12 }, (_, idx) => ({
    cycleId: createdCycle.id,
    weekNumber: idx + 1,
    milestone: body.milestones?.[idx]?.trim() ?? "",
    reviewNote: "",
    finalScore: null,
    status: (idx === 0 ? "active" : "upcoming") as
      | "active"
      | "upcoming"
      | "reviewed",
  }));

  await db.insert(weeks).values(weekRows);

  return NextResponse.json({ cycle: createdCycle }, { status: 201 });
}
