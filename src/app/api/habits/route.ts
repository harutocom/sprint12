import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { habits } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";
import { normalizeDaysInput, parseDaysOfWeek } from "@/lib/habits";
import type { HabitKind } from "@/types/sprint";

export async function POST(request: Request) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const body = (await request.json()) as {
    kind?: HabitKind;
    title?: string;
    daysOfWeek?: number[];
  };

  const kind = body.kind;
  const title = body.title?.trim();

  if (
    !title ||
    (kind !== "morning" && kind !== "evening" && kind !== "training")
  ) {
    return NextResponse.json(
      { error: "valid kind and title are required" },
      { status: 400 },
    );
  }

  const days =
    kind === "training"
      ? normalizeDaysInput(body.daysOfWeek)
      : [0, 1, 2, 3, 4, 5, 6];

  if (kind === "training" && days.length === 0) {
    return NextResponse.json(
      { error: "at least one dayOfWeek is required for training" },
      { status: 400 },
    );
  }

  const db = getDb();
  const sameKind = await db
    .select({ sortOrder: habits.sortOrder })
    .from(habits)
    .where(eq(habits.kind, kind));
  const maxOrder = sameKind.reduce((m, r) => Math.max(m, r.sortOrder), -1);

  const [created] = await db
    .insert(habits)
    .values({
      kind,
      title,
      daysOfWeek: JSON.stringify(days),
      sortOrder: maxOrder + 1,
      active: true,
    })
    .returning();

  return NextResponse.json(
    {
      habit: {
        id: created.id,
        kind: created.kind,
        title: created.title,
        daysOfWeek: parseDaysOfWeek(created.daysOfWeek),
        sortOrder: created.sortOrder,
        active: created.active,
        createdAt: created.createdAt.toISOString(),
      },
    },
    { status: 201 },
  );
}
