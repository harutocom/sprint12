import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { tasks } from "@/db/schema";
import { ensureDbConfigured, parseIntId } from "@/lib/api-helpers";
import { addDays, addMonths, getJstToday } from "@/lib/dates";
import type { TaskPriority, TaskRepeatRule } from "@/types/sprint";

function toTaskDto(row: typeof tasks.$inferSelect) {
  return {
    id: row.id,
    title: row.title,
    priority: row.priority,
    dueDate: row.dueDate,
    dueHour: row.dueHour,
    repeatRule: row.repeatRule,
    remindOffsetHours: row.remindOffsetHours,
    remindedAt: row.remindedAt ? row.remindedAt.toISOString() : null,
    completed: row.completed,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function nextDueDate(baseDate: string, rule: TaskRepeatRule): string | null {
  if (rule === "daily") return addDays(baseDate, 1);
  if (rule === "weekly") return addDays(baseDate, 7);
  if (rule === "monthly") return addMonths(baseDate, 1);
  return null;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const { id: rawId } = await context.params;
  const id = parseIntId(rawId);
  if (!id) {
    return NextResponse.json({ error: "Invalid task id" }, { status: 400 });
  }

  const body = (await request.json()) as {
    title?: string;
    priority?: TaskPriority;
    dueDate?: string | null;
    dueHour?: number | null;
    repeatRule?: TaskRepeatRule;
    remindOffsetHours?: number | null;
    completed?: boolean;
  };

  const db = getDb();
  const [existing] = await db
    .select()
    .from(tasks)
    .where(eq(tasks.id, id))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  const updates: Partial<typeof tasks.$inferInsert> = {};
  let scheduleChanged = false;

  if (typeof body.title === "string" && body.title.trim()) {
    updates.title = body.title.trim();
  }
  if (
    body.priority === "high" ||
    body.priority === "medium" ||
    body.priority === "low"
  ) {
    updates.priority = body.priority;
  }
  if (body.dueDate === null || body.dueDate === "") {
    updates.dueDate = null;
    updates.dueHour = null;
    updates.remindOffsetHours = null;
    scheduleChanged = true;
  } else if (
    typeof body.dueDate === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(body.dueDate)
  ) {
    updates.dueDate = body.dueDate;
    scheduleChanged = true;
  }
  if (body.dueHour === null) {
    updates.dueHour = null;
    scheduleChanged = true;
  } else if (
    typeof body.dueHour === "number" &&
    Number.isInteger(body.dueHour) &&
    body.dueHour >= 0 &&
    body.dueHour <= 23
  ) {
    updates.dueHour = body.dueHour;
    scheduleChanged = true;
  }
  if (
    body.repeatRule === "none" ||
    body.repeatRule === "daily" ||
    body.repeatRule === "weekly" ||
    body.repeatRule === "monthly"
  ) {
    updates.repeatRule = body.repeatRule;
  }
  if (body.remindOffsetHours === null) {
    updates.remindOffsetHours = null;
    scheduleChanged = true;
  } else if (
    typeof body.remindOffsetHours === "number" &&
    Number.isInteger(body.remindOffsetHours) &&
    body.remindOffsetHours >= 0 &&
    body.remindOffsetHours <= 168
  ) {
    updates.remindOffsetHours = body.remindOffsetHours;
    scheduleChanged = true;
  }

  if (scheduleChanged) {
    updates.remindedAt = null;
  }

  const completingNow = body.completed === true && !existing.completed;
  if (typeof body.completed === "boolean") {
    updates.completed = body.completed;
    updates.completedAt = body.completed ? new Date() : null;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No valid fields to update" },
      { status: 400 },
    );
  }

  const [updated] = await db
    .update(tasks)
    .set(updates)
    .where(eq(tasks.id, id))
    .returning();

  let nextTaskDto = null;
  if (completingNow && updated.repeatRule !== "none") {
    const baseDate = updated.dueDate ?? getJstToday();
    const nextDue = nextDueDate(baseDate, updated.repeatRule);
    if (nextDue) {
      const [createdNext] = await db
        .insert(tasks)
        .values({
          title: updated.title,
          priority: updated.priority,
          dueDate: nextDue,
          dueHour: updated.dueHour,
          repeatRule: updated.repeatRule,
          remindOffsetHours: updated.remindOffsetHours,
          remindedAt: null,
          completed: false,
          completedAt: null,
        })
        .returning();
      nextTaskDto = toTaskDto(createdNext);
    }
  }

  return NextResponse.json({
    task: toTaskDto(updated),
    nextTask: nextTaskDto,
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const { id: rawId } = await context.params;
  const id = parseIntId(rawId);
  if (!id) {
    return NextResponse.json({ error: "Invalid task id" }, { status: 400 });
  }

  const db = getDb();
  const [deleted] = await db
    .delete(tasks)
    .where(eq(tasks.id, id))
    .returning();

  if (!deleted) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  return NextResponse.json({ deletedId: deleted.id });
}
