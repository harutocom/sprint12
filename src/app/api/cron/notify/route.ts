import { and, asc, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { cycles, pushSubscriptions, tactics, tasks, weeks } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";
import {
  computeScore,
  getCurrentWeekNumber,
  getDayOfWeek,
  getJstHour,
  getJstToday,
  shiftJstDateHour,
} from "@/lib/dates";
import { isPushConfigured, sendPushPayload } from "@/lib/push";

export const dynamic = "force-dynamic";

type NotifySlot = "morning" | "evening" | "wam";

function buildMessage(
  slot: NotifySlot,
  info: {
    hasCycle: boolean;
    weekLabel: string;
    total: number;
    score: number;
    todayRemaining: number;
  },
): { title: string; body: string; url: string } {
  if (!info.hasCycle) {
    return {
      title: "Sprint12",
      body: "今日の戦術を確認しましょう",
      url: "/",
    };
  }
  if (slot === "morning") {
    return {
      title: `Sprint12 ・ ${info.weekLabel} 朝の確認`,
      body:
        info.todayRemaining > 0
          ? `今日の戦術はあと ${info.todayRemaining} 件。今日も一歩進めよう`
          : `${info.weekLabel}（現在 ${info.score}%）。今日の戦術を1つ開いて確認しよう`,
      url: "/",
    };
  }
  if (slot === "evening") {
    return {
      title: `Sprint12 ・ ${info.weekLabel} 夜の振り返り`,
      body:
        info.total > 0
          ? `今日のチェック＆ひとこと（現在スコア ${info.score}%）`
          : `今日のひとことジャーナルを残しておこう`,
      url: "/",
    };
  }
  return {
    title: `Sprint12 ・ ${info.weekLabel} 週次レビュー（WAM）`,
    body: `今週の実行スコアは ${info.score}%。振り返って来週の戦術を決めよう`,
    url: "/",
  };
}

export async function GET(request: Request) {
  const unconfigured = ensureDbConfigured();
  if (unconfigured) return unconfigured;

  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  if (!isPushConfigured()) {
    return NextResponse.json(
      { error: "VAPID environment variables are not configured" },
      { status: 503 },
    );
  }

  const { searchParams } = new URL(request.url);
  const rawSlot = searchParams.get("slot") ?? "auto";

  const db = getDb();
  const allSubs = await db.select().from(pushSubscriptions);
  if (allSubs.length === 0) {
    return NextResponse.json({
      mode: rawSlot,
      sent: 0,
      skipped: "no subscribers",
    });
  }

  const today = getJstToday();
  const todayDow = getDayOfWeek(today); // 0=Mon .. 6=Sun
  const currentHour = getJstHour();

  const [cycleRow] = await db
    .select()
    .from(cycles)
    .orderBy(asc(cycles.status), desc(cycles.createdAt))
    .limit(1);

  let info = {
    hasCycle: false,
    weekLabel: "W01",
    total: 0,
    score: 0,
    todayRemaining: 0,
  };

  if (cycleRow) {
    const weekNumber = getCurrentWeekNumber(cycleRow.startDate, today);
    const weekLabel = `W${String(weekNumber).padStart(2, "0")}`;

    const [activeWeek] = await db
      .select()
      .from(weeks)
      .where(
        and(eq(weeks.cycleId, cycleRow.id), eq(weeks.weekNumber, weekNumber)),
      )
      .limit(1);

    const weekTactics = activeWeek
      ? await db
          .select()
          .from(tactics)
          .where(eq(tactics.weekId, activeWeek.id))
      : [];

    const total = weekTactics.length;
    const completed = weekTactics.filter((t) => t.completed).length;
    const score = computeScore(completed, total);
    const todayRemaining = weekTactics.filter(
      (t) => t.dayOfWeek === todayDow && !t.completed,
    ).length;

    info = { hasCycle: true, weekLabel, total, score, todayRemaining };
  }

  // Manual single-slot trigger (?slot=morning|evening|wam)
  if (rawSlot === "morning" || rawSlot === "evening" || rawSlot === "wam") {
    const targets = allSubs.filter((s) =>
      rawSlot === "morning"
        ? s.morningEnabled
        : rawSlot === "evening"
          ? s.eveningEnabled
          : s.wamEnabled,
    );
    if (targets.length === 0) {
      return NextResponse.json({
        mode: rawSlot,
        sent: 0,
        skipped: "no matching subscribers",
      });
    }
    const result = await sendPushPayload(targets, buildMessage(rawSlot, info));
    return NextResponse.json({ mode: rawSlot, ...result });
  }

  // Auto hourly mode (?slot=auto or omitted)
  const morningTargets = allSubs.filter(
    (s) => s.morningEnabled && s.morningHour === currentHour,
  );
  const eveningTargets = allSubs.filter(
    (s) => s.eveningEnabled && s.eveningHour === currentHour,
  );
  const wamTargets =
    todayDow === 6
      ? allSubs.filter((s) => s.wamEnabled && s.wamHour === currentHour)
      : [];

  // Check task advance reminders matching current (today, currentHour)
  const candidateTasks = await db
    .select()
    .from(tasks)
    .where(
      and(
        eq(tasks.completed, false),
        isNotNull(tasks.dueDate),
        isNotNull(tasks.remindOffsetHours),
        isNull(tasks.remindedAt),
      ),
    );

  const dueTaskReminders = candidateTasks.filter((t) => {
    if (!t.dueDate || t.remindOffsetHours === null) return false;
    const baseHour = t.dueHour ?? 9;
    const target = shiftJstDateHour(t.dueDate, baseHour, -t.remindOffsetHours);
    return target.date === today && target.hour === currentHour;
  });

  const [morningRes, eveningRes, wamRes, taskReminderRes] = await Promise.all([
    morningTargets.length > 0
      ? sendPushPayload(morningTargets, buildMessage("morning", info))
      : Promise.resolve({ sent: 0, removed: 0, failed: 0 }),
    eveningTargets.length > 0
      ? sendPushPayload(eveningTargets, buildMessage("evening", info))
      : Promise.resolve({ sent: 0, removed: 0, failed: 0 }),
    wamTargets.length > 0
      ? sendPushPayload(wamTargets, buildMessage("wam", info))
      : Promise.resolve({ sent: 0, removed: 0, failed: 0 }),
    (async () => {
      if (dueTaskReminders.length === 0) return { count: 0, sent: 0 };
      let totalSent = 0;
      for (const t of dueTaskReminders) {
        const offsetLabel =
          t.remindOffsetHours === 0
            ? "予定時刻になりました"
            : `あと ${t.remindOffsetHours} 時間`;
        const res = await sendPushPayload(allSubs, {
          title: `タスク通知：${t.title}`,
          body: `${offsetLabel}（${t.dueDate}${t.dueHour !== null ? ` ${String(t.dueHour).padStart(2, "0")}:00` : ""}）`,
          url: "/",
        });
        totalSent += res.sent;
        await db
          .update(tasks)
          .set({ remindedAt: new Date() })
          .where(eq(tasks.id, t.id));
      }
      return { count: dueTaskReminders.length, sent: totalSent };
    })(),
  ]);

  return NextResponse.json({
    mode: "auto",
    jstDate: today,
    jstHour: currentHour,
    jstDayOfWeek: todayDow,
    morning: morningRes,
    evening: eveningRes,
    wam: wamRes,
    taskReminders: taskReminderRes,
  });
}
