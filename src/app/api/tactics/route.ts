import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { tactics } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";

export async function POST(request: Request) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const body = (await request.json()) as {
    weekId?: number;
    title?: string;
    dayOfWeek?: number;
    daysOfWeek?: number[];
  };

  const weekId = Number(body.weekId);
  const title = body.title?.trim();
  const rawDays = Array.isArray(body.daysOfWeek)
    ? body.daysOfWeek
    : typeof body.dayOfWeek === "number"
      ? [body.dayOfWeek]
      : [];

  const days = Array.from(
    new Set(rawDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)),
  ).sort((a, b) => a - b);

  if (!Number.isInteger(weekId) || weekId <= 0 || !title || days.length === 0) {
    return NextResponse.json(
      { error: "weekId, title, and valid dayOfWeek/daysOfWeek are required" },
      { status: 400 },
    );
  }

  const db = getDb();
  const created = await db
    .insert(tactics)
    .values(
      days.map((dayOfWeek) => ({
        weekId,
        title,
        dayOfWeek,
        completed: false,
        sortOrder: 0,
      })),
    )
    .returning();

  return NextResponse.json({ tactics: created }, { status: 201 });
}
