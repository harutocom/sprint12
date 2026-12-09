import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { cycles } from "@/db/schema";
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
    return NextResponse.json({ error: "Invalid cycle id" }, { status: 400 });
  }

  const body = (await request.json()) as {
    title?: string;
    goalTitle?: string;
    goalLagTarget?: string;
    goalLagCurrent?: string;
    month1Milestone?: string;
    month2Milestone?: string;
    month3Milestone?: string;
    status?: "active" | "completed";
  };

  const updates: Partial<typeof cycles.$inferInsert> = {};
  if (typeof body.title === "string" && body.title.trim()) {
    updates.title = body.title.trim();
  }
  if (typeof body.goalTitle === "string" && body.goalTitle.trim()) {
    updates.goalTitle = body.goalTitle.trim();
  }
  if (typeof body.goalLagTarget === "string") {
    updates.goalLagTarget = body.goalLagTarget.trim();
  }
  if (typeof body.goalLagCurrent === "string") {
    updates.goalLagCurrent = body.goalLagCurrent.trim();
  }
  if (typeof body.month1Milestone === "string") {
    updates.month1Milestone = body.month1Milestone.trim();
  }
  if (typeof body.month2Milestone === "string") {
    updates.month2Milestone = body.month2Milestone.trim();
  }
  if (typeof body.month3Milestone === "string") {
    updates.month3Milestone = body.month3Milestone.trim();
  }
  if (body.status === "active" || body.status === "completed") {
    updates.status = body.status;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid fields to update" },
      { status: 400 },
    );
  }

  const db = getDb();
  const [updated] = await db
    .update(cycles)
    .set(updates)
    .where(eq(cycles.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Cycle not found" }, { status: 404 });
  }

  return NextResponse.json({ cycle: updated });
}
