import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { studyLogs, studySubjects } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";
import { getJstToday } from "@/lib/dates";

export async function POST(request: Request) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const body = (await request.json()) as {
    subjectId?: number;
    date?: string;
    minutes?: number;
    memo?: string;
    nextNote?: string;
  };

  const subjectId =
    typeof body.subjectId === "number" &&
    Number.isInteger(body.subjectId) &&
    body.subjectId > 0
      ? body.subjectId
      : null;

  const minutes =
    typeof body.minutes === "number" && Number.isFinite(body.minutes)
      ? Math.round(body.minutes)
      : null;

  if (!subjectId || !minutes || minutes < 1 || minutes > 1440) {
    return NextResponse.json(
      { error: "valid subjectId and minutes (1..1440) are required" },
      { status: 400 },
    );
  }

  const date =
    typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ? body.date
      : getJstToday();
  const memo = typeof body.memo === "string" ? body.memo.trim() : "";
  const nextNote = typeof body.nextNote === "string" ? body.nextNote.trim() : "";

  const db = getDb();
  const [subject] = await db
    .select({ id: studySubjects.id })
    .from(studySubjects)
    .where(eq(studySubjects.id, subjectId))
    .limit(1);

  if (!subject) {
    return NextResponse.json({ error: "Subject not found" }, { status: 404 });
  }

  const [created] = await db
    .insert(studyLogs)
    .values({
      subjectId,
      date,
      minutes,
      memo,
      nextNote,
    })
    .returning();

  if (nextNote) {
    await db
      .update(studySubjects)
      .set({ nextNote })
      .where(eq(studySubjects.id, subjectId));
  }

  return NextResponse.json(
    {
      log: {
        id: created.id,
        subjectId: created.subjectId,
        date: created.date,
        minutes: created.minutes,
        memo: created.memo,
        nextNote: created.nextNote,
        createdAt: created.createdAt.toISOString(),
      },
    },
    { status: 201 },
  );
}
