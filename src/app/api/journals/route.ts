import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { journals } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";

export async function PUT(request: Request) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const body = (await request.json()) as {
    cycleId?: number;
    date?: string;
    content?: string;
  };

  const cycleId = Number(body.cycleId);
  const date = body.date?.trim();
  const content = typeof body.content === "string" ? body.content : "";

  if (
    !Number.isInteger(cycleId) ||
    cycleId <= 0 ||
    !date ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {
    return NextResponse.json(
      { error: "cycleId and valid YYYY-MM-DD date are required" },
      { status: 400 },
    );
  }

  const db = getDb();
  const [saved] = await db
    .insert(journals)
    .values({
      cycleId,
      date,
      content,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [journals.cycleId, journals.date],
      set: {
        content,
        updatedAt: new Date(),
      },
    })
    .returning();

  return NextResponse.json({
    journal: {
      id: saved.id,
      cycleId: saved.cycleId,
      date: saved.date,
      content: saved.content,
      updatedAt: saved.updatedAt.toISOString(),
    },
  });
}
