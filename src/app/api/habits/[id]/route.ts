import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { habits } from "@/db/schema";
import { ensureDbConfigured, parseIntId } from "@/lib/api-helpers";
import { normalizeDaysInput, parseDaysOfWeek } from "@/lib/habits";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const { id: rawId } = await context.params;
  const id = parseIntId(rawId);
  if (!id) {
    return NextResponse.json({ error: "Invalid habit id" }, { status: 400 });
  }

  const body = (await request.json()) as {
    title?: string;
    daysOfWeek?: number[];
    sortOrder?: number;
    active?: boolean;
  };

  const updates: Partial<typeof habits.$inferInsert> = {};
  if (typeof body.title === "string" && body.title.trim()) {
    updates.title = body.title.trim();
  }
  if (Array.isArray(body.daysOfWeek)) {
    const normalized = normalizeDaysInput(body.daysOfWeek);
    if (normalized.length > 0) {
      updates.daysOfWeek = JSON.stringify(normalized);
    }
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
    .update(habits)
    .set(updates)
    .where(eq(habits.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Habit not found" }, { status: 404 });
  }

  return NextResponse.json({
    habit: {
      id: updated.id,
      kind: updated.kind,
      title: updated.title,
      daysOfWeek: parseDaysOfWeek(updated.daysOfWeek),
      sortOrder: updated.sortOrder,
      active: updated.active,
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
    return NextResponse.json({ error: "Invalid habit id" }, { status: 400 });
  }

  // Soft-archive to preserve historical habit logs
  const db = getDb();
  const [updated] = await db
    .update(habits)
    .set({ active: false })
    .where(eq(habits.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Habit not found" }, { status: 404 });
  }

  return NextResponse.json({ deletedId: updated.id });
}
