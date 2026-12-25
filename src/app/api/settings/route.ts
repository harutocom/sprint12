import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { userSettings } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";

export async function PUT(request: Request) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const body = (await request.json()) as {
    birthDate?: string | null;
    lifeExpectancyYears?: number;
    showSeconds?: boolean;
  };

  let birthDate: string | null | undefined = undefined;
  if (body.birthDate === null || body.birthDate === "") {
    birthDate = null;
  } else if (
    typeof body.birthDate === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(body.birthDate)
  ) {
    birthDate = body.birthDate;
  }

  const lifeExpectancyYears =
    typeof body.lifeExpectancyYears === "number" &&
    Number.isInteger(body.lifeExpectancyYears) &&
    body.lifeExpectancyYears >= 30 &&
    body.lifeExpectancyYears <= 120
      ? body.lifeExpectancyYears
      : undefined;

  const showSeconds =
    typeof body.showSeconds === "boolean" ? body.showSeconds : undefined;

  const db = getDb();
  const [existing] = await db
    .select()
    .from(userSettings)
    .orderBy(asc(userSettings.id))
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(userSettings)
      .set({
        ...(birthDate !== undefined ? { birthDate } : {}),
        ...(lifeExpectancyYears !== undefined ? { lifeExpectancyYears } : {}),
        ...(showSeconds !== undefined ? { showSeconds } : {}),
        updatedAt: new Date(),
      })
      .where(eq(userSettings.id, existing.id))
      .returning();

    return NextResponse.json({
      settings: {
        birthDate: updated.birthDate,
        lifeExpectancyYears: updated.lifeExpectancyYears,
        showSeconds: updated.showSeconds,
      },
    });
  }

  const [created] = await db
    .insert(userSettings)
    .values({
      birthDate: birthDate ?? null,
      lifeExpectancyYears: lifeExpectancyYears ?? 80,
      showSeconds: showSeconds ?? true,
      updatedAt: new Date(),
    })
    .returning();

  return NextResponse.json({
    settings: {
      birthDate: created.birthDate,
      lifeExpectancyYears: created.lifeExpectancyYears,
      showSeconds: created.showSeconds,
    },
  });
}
