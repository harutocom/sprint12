import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { studySubjects } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";

export async function POST(request: Request) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const body = (await request.json()) as {
    title?: string;
    weeklyGoalMinutes?: number;
    nextNote?: string;
  };

  const title = body.title?.trim();
  if (!title) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }

  const rawGoal =
    typeof body.weeklyGoalMinutes === "number" &&
    Number.isFinite(body.weeklyGoalMinutes)
      ? Math.round(body.weeklyGoalMinutes)
      : 180;
  const weeklyGoalMinutes = Math.max(0, Math.min(10080, rawGoal));
  const nextNote = typeof body.nextNote === "string" ? body.nextNote.trim() : "";

  const db = getDb();
  const existing = await db
    .select({ sortOrder: studySubjects.sortOrder })
    .from(studySubjects)
    .where(eq(studySubjects.active, true));
  const maxOrder = existing.reduce((m, r) => Math.max(m, r.sortOrder), -1);

  const [created] = await db
    .insert(studySubjects)
    .values({
      title,
      weeklyGoalMinutes,
      nextNote,
      sortOrder: maxOrder + 1,
      active: true,
    })
    .returning();

  return NextResponse.json(
    {
      subject: {
        id: created.id,
        title: created.title,
        weeklyGoalMinutes: created.weeklyGoalMinutes,
        nextNote: created.nextNote,
        sortOrder: created.sortOrder,
        active: created.active,
        totalMinutes: 0,
        createdAt: created.createdAt.toISOString(),
      },
    },
    { status: 201 },
  );
}
