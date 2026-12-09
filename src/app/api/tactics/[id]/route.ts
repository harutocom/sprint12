import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { tactics } from "@/db/schema";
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
    return NextResponse.json({ error: "Invalid tactic id" }, { status: 400 });
  }

  const body = (await request.json()) as {
    completed?: boolean;
    title?: string;
    dayOfWeek?: number;
  };

  const updates: Partial<typeof tactics.$inferInsert> = {};
  if (typeof body.completed === "boolean") {
    updates.completed = body.completed;
  }
  if (typeof body.title === "string" && body.title.trim()) {
    updates.title = body.title.trim();
  }
  if (
    typeof body.dayOfWeek === "number" &&
    Number.isInteger(body.dayOfWeek) &&
    body.dayOfWeek >= 0 &&
    body.dayOfWeek <= 6
  ) {
    updates.dayOfWeek = body.dayOfWeek;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid fields to update" },
      { status: 400 },
    );
  }

  const db = getDb();
  const [updated] = await db
    .update(tactics)
    .set(updates)
    .where(eq(tactics.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Tactic not found" }, { status: 404 });
  }

  return NextResponse.json({ tactic: updated });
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
    return NextResponse.json({ error: "Invalid tactic id" }, { status: 400 });
  }

  const db = getDb();
  const [deleted] = await db
    .delete(tactics)
    .where(eq(tactics.id, id))
    .returning();

  if (!deleted) {
    return NextResponse.json({ error: "Tactic not found" }, { status: 404 });
  }

  return NextResponse.json({ deletedId: deleted.id });
}
