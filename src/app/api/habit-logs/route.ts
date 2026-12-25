import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { habitLogs } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";

export async function PUT(request: Request) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const body = (await request.json()) as {
    habitId?: number;
    date?: string;
    completed?: boolean;
  };

  const habitId = Number(body.habitId);
  const date = body.date?.trim();
  const completed =
    typeof body.completed === "boolean" ? body.completed : true;

  if (
    !Number.isInteger(habitId) ||
    habitId <= 0 ||
    !date ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {
    return NextResponse.json(
      { error: "habitId and valid YYYY-MM-DD date are required" },
      { status: 400 },
    );
  }

  const db = getDb();
  const [saved] = await db
    .insert(habitLogs)
    .values({
      habitId,
      date,
      completed,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [habitLogs.habitId, habitLogs.date],
      set: {
        completed,
        updatedAt: new Date(),
      },
    })
    .returning();

  return NextResponse.json({
    log: {
      id: saved.id,
      habitId: saved.habitId,
      date: saved.date,
      completed: saved.completed,
      updatedAt: saved.updatedAt.toISOString(),
    },
  });
}
