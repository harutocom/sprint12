import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { studyLogs } from "@/db/schema";
import { ensureDbConfigured, parseIntId } from "@/lib/api-helpers";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const { id: rawId } = await context.params;
  const id = parseIntId(rawId);
  if (!id) {
    return NextResponse.json({ error: "Invalid log id" }, { status: 400 });
  }

  const db = getDb();
  const [deleted] = await db
    .delete(studyLogs)
    .where(eq(studyLogs.id, id))
    .returning();

  if (!deleted) {
    return NextResponse.json({ error: "Study log not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
