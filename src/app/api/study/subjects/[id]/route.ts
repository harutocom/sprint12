import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { studyLogs, studySubjects } from "@/db/schema";
import { ensureDbConfigured, parseIntId } from "@/lib/api-helpers";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const { id: rawId } = await context.params;
  const id = parseIntId(rawId);
  if (!id) {
    return NextResponse.json({ error: "Invalid subject id" }, { status: 400 });
  }

  const body = (await request.json()) as {
    title?: string;
    weeklyGoalMinutes?: number;
    nextNote?: string;
    sortOrder?: number;
    active?: boolean;
  };

  const updates: Partial<typeof studySubjects.$inferInsert> = {};
  if (typeof body.title === "string" && body.title.trim()) {
    updates.title = body.title.trim();
  }
  if (
    typeof body.weeklyGoalMinutes === "number" &&
    Number.isFinite(body.weeklyGoalMinutes)
  ) {
    updates.weeklyGoalMinutes = Math.max(
      0,
      Math.min(10080, Math.round(body.weeklyGoalMinutes)),
    );
  }
  if (typeof body.nextNote === "string") {
    updates.nextNote = body.nextNote.trim();
  }
  if (typeof body.sortOrder === "number" && Number.isInteger(body.sortOrder)) {
    updates.sortOrder = body.sortOrder;
  }
  if (typeof body.active === "boolean") {
    updates.active = body.active;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid fields to update" },
      { status: 400 },
    );
  }

  const db = getDb();
  const [updated] = await db
    .update(studySubjects)
    .set(updates)
    .where(eq(studySubjects.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Subject not found" }, { status: 404 });
  }

  const [sumRow] = await db
    .select({
      totalMinutes: sql<number>`coalesce(sum(${studyLogs.minutes}), 0)::int`,
    })
    .from(studyLogs)
    .where(eq(studyLogs.subjectId, id));

  return NextResponse.json({
    subject: {
      id: updated.id,
      title: updated.title,
      weeklyGoalMinutes: updated.weeklyGoalMinutes,
      nextNote: updated.nextNote,
      sortOrder: updated.sortOrder,
      active: updated.active,
      totalMinutes: sumRow?.totalMinutes ?? 0,
      createdAt: updated.createdAt.toISOString(),
    },
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const { id: rawId } = await context.params;
  const id = parseIntId(rawId);
  if (!id) {
    return NextResponse.json({ error: "Invalid subject id" }, { status: 400 });
  }

  // Soft-archive to preserve historical study logs
  const db = getDb();
  const [updated] = await db
    .update(studySubjects)
    .set({ active: false })
    .where(eq(studySubjects.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Subject not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
