import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { habits } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";

export async function POST(request: Request) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const body = (await request.json()) as { orderedIds?: number[] };
  if (!Array.isArray(body.orderedIds) || body.orderedIds.length === 0) {
    return NextResponse.json(
      { error: "orderedIds must be a non-empty array" },
      { status: 400 },
    );
  }

  const ids = body.orderedIds.filter(
    (id): id is number => Number.isInteger(id) && id > 0,
  );

  const db = getDb();
  await Promise.all(
    ids.map((id, idx) =>
      db.update(habits).set({ sortOrder: idx }).where(eq(habits.id, id)),
    ),
  );

  return NextResponse.json({ ok: true });
}
