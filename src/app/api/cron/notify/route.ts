import { and, asc, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { cycles, pushSubscriptions, tactics, weeks } from "@/db/schema";
import { ensureDbConfigured } from "@/lib/api-helpers";
import {
  computeScore,
  getCurrentWeekNumber,
  getDayOfWeek,
  getJstToday,
} from "@/lib/dates";
import { isPushConfigured, sendPushPayload } from "@/lib/push";

export const dynamic = "force-dynamic";

type NotifySlot = "morning" | "evening" | "wam";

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
  const rawSlot = searchParams.get("slot");
  const slot: NotifySlot =
    rawSlot === "evening" || rawSlot === "wam" ? rawSlot : "morning";

  const db = getDb();
  const subs = await db
    .select()
    .from(pushSubscriptions)
    .where(
      slot === "morning"
        ? eq(pushSubscriptions.morningEnabled, true)
        : slot === "evening"
          ? eq(pushSubscriptions.eveningEnabled, true)
          : eq(pushSubscriptions.wamEnabled, true),
    );

  if (subs.length === 0) {
    return NextResponse.json({ slot, sent: 0, skipped: "no subscribers" });
  }

  const today = getJstToday();
  const todayDow = getDayOfWeek(today);

  const [cycleRow] = await db
    .select()
    .from(cycles)
    .orderBy(asc(cycles.status), desc(cycles.createdAt))
    .limit(1);

  let title = "Sprint12";
  let body = "今日の戦術を確認しましょう";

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

    if (slot === "morning") {
      title = `Sprint12 ・ ${weekLabel} 朝の確認`;
      body =
        todayRemaining > 0
          ? `今日の戦術はあと ${todayRemaining} 件。今日も一歩進めよう`
          : `${weekLabel}（現在 ${score}%）。今日の戦術を1つ開いて確認しよう`;
    } else if (slot === "evening") {
      title = `Sprint12 ・ ${weekLabel} 夜の振り返り`;
      body =
        total > 0
          ? `今日のチェック＆ひとこと（現在スコア ${score}%）`
          : `今日のひとことジャーナルを残しておこう`;
    } else {
      title = `Sprint12 ・ ${weekLabel} 週次レビュー（WAM）`;
      body = `今週の実行スコアは ${score}%。振り返って来週の戦術を決めよう`;
    }
  }

  const result = await sendPushPayload(subs, { title, body, url: "/" });
  return NextResponse.json({ slot, ...result });
}
