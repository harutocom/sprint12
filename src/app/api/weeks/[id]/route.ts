import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { weeks } from "@/db/schema";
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
    return NextResponse.json({ error: "Invalid week id" }, { status: 400 });
  }

  const body = (await request.json()) as {
    milestone?: string;
    reviewNote?: string;
  };

  const updates: Partial<typeof weeks.$inferInsert> = {};
  if (typeof body.milestone === "string") {
    updates.milestone = body.milestone.trim();
  }
  if (typeof body.reviewNote === "string") {
    updates.reviewNote = body.reviewNote;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid fields to update" },
      { status: 400 },
    );
  }

  const db = getDb();
  const [updated] = await db
    .update(weeks)
    .set(updates)
    .where(eq(weeks.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Week not found" }, { status: 404 });
  }

  return NextResponse.json({ week: updated });
}
