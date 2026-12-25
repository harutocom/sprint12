import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { tasks } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";
import type { TaskPriority, TaskRepeatRule } from "@/types/sprint";

export async function POST(request: Request) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const body = (await request.json()) as {
    title?: string;
    priority?: TaskPriority;
    dueDate?: string | null;
    dueHour?: number | null;
    repeatRule?: TaskRepeatRule;
    remindOffsetHours?: number | null;
  };

  const title = body.title?.trim();
  if (!title) {
    return NextResponse.json({ error: "title is required" }, { status: 400 });
  }

  const priority: TaskPriority =
    body.priority === "high" ||
    body.priority === "medium" ||
    body.priority === "low"
      ? body.priority
      : "medium";

  const dueDate =
    typeof body.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate)
      ? body.dueDate
      : null;

  const dueHour =
    dueDate &&
    typeof body.dueHour === "number" &&
    Number.isInteger(body.dueHour) &&
    body.dueHour >= 0 &&
    body.dueHour <= 23
      ? body.dueHour
      : null;

  const repeatRule: TaskRepeatRule =
    body.repeatRule === "daily" ||
    body.repeatRule === "weekly" ||
    body.repeatRule === "monthly"
      ? body.repeatRule
      : "none";

  const remindOffsetHours =
    dueDate &&
    typeof body.remindOffsetHours === "number" &&
    Number.isInteger(body.remindOffsetHours) &&
    body.remindOffsetHours >= 0 &&
    body.remindOffsetHours <= 168
      ? body.remindOffsetHours
      : null;

  const db = getDb();
  const [created] = await db
    .insert(tasks)
    .values({
      title,
      priority,
      dueDate,
      dueHour,
      repeatRule,
      remindOffsetHours,
      remindedAt: null,
      completed: false,
      completedAt: null,
    })
    .returning();

  return NextResponse.json(
    {
      task: {
        id: created.id,
        title: created.title,
        priority: created.priority,
        dueDate: created.dueDate,
        dueHour: created.dueHour,
        repeatRule: created.repeatRule,
        remindOffsetHours: created.remindOffsetHours,
        remindedAt: null,
        completed: created.completed,
        completedAt: null,
        createdAt: created.createdAt.toISOString(),
      },
    },
    { status: 201 },
  );
}
