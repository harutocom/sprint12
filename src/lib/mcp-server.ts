import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import {
  cycles,
  habitLogs,
  habits,
  journals,
  studyLogs,
  studySubjects,
  tactics,
  tasks,
  userSettings,
  weeks,
} from "@/db/schema";
import {
  addDays,
  addMonths,
  computeScore,
  DAY_LABELS,
  getCurrentWeekNumber,
  getCycleDayNumber,
  getDayOfWeek,
  getJstToday,
  getMondayOfWeek,
  getWeekDates,
} from "@/lib/dates";
import { parseDaysOfWeek } from "@/lib/habits";
import { formatMinutes } from "@/lib/study";

type TaskRepeatRule = "none" | "daily" | "weekly" | "monthly";
type TaskPriority = "high" | "medium" | "low";

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function calcLifeRemaining(
  birthDate: string | null,
  lifeExpectancyYears: number,
) {
  if (!birthDate) return null;
  const [y, m, d] = birthDate.split("-").map(Number);
  if (!y || !m || !d) return null;
  const targetMs = Date.UTC(y + lifeExpectancyYears, m - 1, d, -9, 0, 0);
  const diffSec = Math.floor((targetMs - Date.now()) / 1000);
  if (diffSec <= 0) {
    return {
      birthDate,
      lifeExpectancyYears,
      weeks: 0,
      days: 0,
      hours: 0,
      expired: true,
    };
  }
  const secPerWeek = 7 * 86400;
  const remWeeks = Math.floor(diffSec / secPerWeek);
  const remDays = Math.floor((diffSec % secPerWeek) / 86400);
  const remHours = Math.floor((diffSec % 86400) / 3600);
  return {
    birthDate,
    lifeExpectancyYears,
    weeks: remWeeks,
    days: remDays,
    hours: remHours,
    expired: false,
  };
}

function nextDueDate(baseDate: string, rule: TaskRepeatRule): string | null {
  if (rule === "daily") return addDays(baseDate, 1);
  if (rule === "weekly") return addDays(baseDate, 7);
  if (rule === "monthly") return addMonths(baseDate, 1);
  return null;
}

function toTaskOutput(row: typeof tasks.$inferSelect) {
  return {
    id: row.id,
    title: row.title,
    priority: row.priority,
    dueDate: row.dueDate,
    dueHour: row.dueHour,
    repeatRule: row.repeatRule,
    remindOffsetHours: row.remindOffsetHours,
    completed: row.completed,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function jsonText(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

function errorText(message: string) {
  return {
    content: [{ type: "text" as const, text: message }],
    isError: true,
  };
}

export function createSprint12McpServer(): McpServer {
  const server = new McpServer({
    name: "sprint12",
    version: "1.0.0",
  });

  // -------------------------------------------------------------------------
  // READ-ONLY TOOLS (4)
  // -------------------------------------------------------------------------

  server.tool(
    "get_overview",
    "Sprint12 の今日の全体サマリー（読み取り専用）。12週目標/スコア/今日戦術、習慣・トレーニング達成率、学習時間、雑多タスク件数、残り寿命をまとめて返します。",
    {},
    async () => {
      const db = getDb();
      const today = getJstToday();
      const todayDow = getDayOfWeek(today);
      const yesterday = addDays(today, -1);
      const monday = getMondayOfWeek(today);
      const weekDates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
      const weekDateSet = new Set(weekDates);

      const [
        [cycleRow],
        [settingsRow],
        habitRows,
        habitLogRows,
        taskRows,
        subjectRows,
        studyLogRows,
      ] = await Promise.all([
        db
          .select()
          .from(cycles)
          .orderBy(asc(cycles.status), desc(cycles.createdAt))
          .limit(1),
        db.select().from(userSettings).orderBy(asc(userSettings.id)).limit(1),
        db
          .select()
          .from(habits)
          .where(eq(habits.active, true))
          .orderBy(asc(habits.sortOrder), asc(habits.id)),
        db
          .select()
          .from(habitLogs)
          .where(
            inArray(
              habitLogs.date,
              Array.from(new Set([...weekDates, yesterday])),
            ),
          ),
        db.select().from(tasks).where(eq(tasks.completed, false)),
        db
          .select()
          .from(studySubjects)
          .where(eq(studySubjects.active, true))
          .orderBy(asc(studySubjects.sortOrder), asc(studySubjects.id)),
        db.select().from(studyLogs).where(inArray(studyLogs.date, weekDates)),
      ]);

      let twelveWeek: Record<string, unknown> | null = null;
      if (cycleRow) {
        const weekRows = await db
          .select()
          .from(weeks)
          .where(eq(weeks.cycleId, cycleRow.id))
          .orderBy(asc(weeks.weekNumber));
        const currentWeekNumber = getCurrentWeekNumber(
          cycleRow.startDate,
          today,
        );
        const cycleDayNumber = getCycleDayNumber(cycleRow.startDate, today);
        const activeWeekRow =
          weekRows.find((w) => w.weekNumber === currentWeekNumber) ??
          weekRows[weekRows.length - 1];

        if (activeWeekRow) {
          const weekTactics = await db
            .select()
            .from(tactics)
            .where(eq(tactics.weekId, activeWeekRow.id))
            .orderBy(
              asc(tactics.dayOfWeek),
              asc(tactics.sortOrder),
              asc(tactics.id),
            );
          const completedTotal = weekTactics.filter((t) => t.completed).length;
          const todayTactics = weekTactics.filter(
            (t) => t.dayOfWeek === todayDow,
          );
          twelveWeek = {
            cycleTitle: cycleRow.title,
            goalTitle: cycleRow.goalTitle,
            goalLagTarget: cycleRow.goalLagTarget,
            goalLagCurrent: cycleRow.goalLagCurrent,
            currentWeekNumber: activeWeekRow.weekNumber,
            cycleDayNumber,
            weekMilestone: activeWeekRow.milestone,
            weekScore: computeScore(completedTotal, weekTactics.length),
            weekCompleted: completedTotal,
            weekTotal: weekTactics.length,
            todayTactics: todayTactics.map((t) => ({
              title: t.title,
              completed: t.completed,
            })),
          };
        }
      }

      const doneSet = new Set(
        habitLogRows
          .filter((l) => l.completed)
          .map((l) => `${l.habitId}:${l.date}`),
      );
      const routines = habitRows.filter(
        (h) => h.kind === "morning" || h.kind === "evening",
      );
      const todayRoutineDone = routines.filter((h) =>
        doneSet.has(`${h.id}:${today}`),
      ).length;

      const trainings = habitRows.filter((h) => h.kind === "training");
      let weekTrainTotal = 0;
      let weekTrainDone = 0;
      for (const d of weekDates) {
        const dow = getDayOfWeek(d);
        for (const t of trainings) {
          if (!parseDaysOfWeek(t.daysOfWeek).includes(dow)) continue;
          weekTrainTotal += 1;
          if (doneSet.has(`${t.id}:${d}`)) weekTrainDone += 1;
        }
      }

      const activeSubjectIds = new Set(subjectRows.map((s) => s.id));
      const weekStudyMinutes = studyLogRows
        .filter(
          (l) => activeSubjectIds.has(l.subjectId) && weekDateSet.has(l.date),
        )
        .reduce((sum, l) => sum + l.minutes, 0);
      const todayStudyMinutes = studyLogRows
        .filter((l) => activeSubjectIds.has(l.subjectId) && l.date === today)
        .reduce((sum, l) => sum + l.minutes, 0);
      const weekStudyGoalMinutes = subjectRows.reduce(
        (sum, s) => sum + Math.max(0, s.weeklyGoalMinutes),
        0,
      );

      const highPriorityTasks = taskRows.filter((t) => t.priority === "high");
      const dueTodayOrOverdue = taskRows.filter(
        (t) => t.dueDate && t.dueDate <= today,
      );

      const lifeRemaining = settingsRow
        ? calcLifeRemaining(
            settingsRow.birthDate,
            settingsRow.lifeExpectancyYears,
          )
        : null;

      return jsonText({
        today,
        dayOfWeek: DAY_LABELS[todayDow],
        lifeRemaining,
        twelveWeek,
        routineToday: {
          completed: todayRoutineDone,
          total: routines.length,
          score: computeScore(todayRoutineDone, routines.length),
        },
        trainingThisWeek: {
          completed: weekTrainDone,
          total: weekTrainTotal,
          score: computeScore(weekTrainDone, weekTrainTotal),
        },
        study: {
          todayMinutes: todayStudyMinutes,
          todayFormatted: formatMinutes(todayStudyMinutes),
          weekMinutes: weekStudyMinutes,
          weekFormatted: formatMinutes(weekStudyMinutes),
          weekGoalMinutes: weekStudyGoalMinutes,
          weekGoalFormatted: formatMinutes(weekStudyGoalMinutes),
          weekScore:
            weekStudyGoalMinutes > 0
              ? Math.round((weekStudyMinutes / weekStudyGoalMinutes) * 100)
              : 0,
        },
        tasks: {
          incompleteCount: taskRows.length,
          highPriorityCount: highPriorityTasks.length,
          dueTodayOrOverdueCount: dueTodayOrOverdue.length,
        },
      });
    },
  );

  server.tool(
    "get_twelve_week_state",
    "12週サイクルの詳細（読み取り専用）。目標、月別マイルストーン、全12週のスコア/振り返り、今週の戦術、ジャーナルを返します。WAM振り返りや計画の壁打ちに使えます。",
    {
      includeAllJournals: z
        .boolean()
        .optional()
        .describe(
          "true の場合はサイクル内の全ジャーナルを返す（デフォルト false: 直近14件）",
        ),
    },
    async ({ includeAllJournals = false }) => {
      const db = getDb();
      const today = getJstToday();
      const [cycleRow] = await db
        .select()
        .from(cycles)
        .orderBy(asc(cycles.status), desc(cycles.createdAt))
        .limit(1);

      if (!cycleRow) {
        return jsonText({ today, cycle: null });
      }

      const [weekRows, journalRows] = await Promise.all([
        db
          .select()
          .from(weeks)
          .where(eq(weeks.cycleId, cycleRow.id))
          .orderBy(asc(weeks.weekNumber)),
        db
          .select()
          .from(journals)
          .where(eq(journals.cycleId, cycleRow.id))
          .orderBy(desc(journals.date)),
      ]);

      const weekIds = weekRows.map((w) => w.id);
      const tacticRows =
        weekIds.length > 0
          ? await db
              .select()
              .from(tactics)
              .where(inArray(tactics.weekId, weekIds))
              .orderBy(
                asc(tactics.dayOfWeek),
                asc(tactics.sortOrder),
                asc(tactics.id),
              )
          : [];

      const tacticsByWeek = new Map<number, typeof tacticRows>();
      for (const t of tacticRows) {
        const list = tacticsByWeek.get(t.weekId) ?? [];
        list.push(t);
        tacticsByWeek.set(t.weekId, list);
      }

      const currentWeekNumber = getCurrentWeekNumber(cycleRow.startDate, today);
      const cycleDayNumber = getCycleDayNumber(cycleRow.startDate, today);

      const weekSummaries = weekRows.map((w) => {
        const wt = tacticsByWeek.get(w.id) ?? [];
        const completed = wt.filter((t) => t.completed).length;
        const dates = getWeekDates(cycleRow.startDate, w.weekNumber);
        const score =
          w.status === "reviewed" && w.finalScore !== null
            ? w.finalScore
            : computeScore(completed, wt.length);
        return {
          weekNumber: w.weekNumber,
          dateRange: `${dates[0]} 〜 ${dates[6]}`,
          status: w.status,
          milestone: w.milestone,
          score,
          completedTactics: completed,
          totalTactics: wt.length,
          reviewNote: w.reviewNote,
        };
      });

      const activeWeekRow =
        weekRows.find((w) => w.weekNumber === currentWeekNumber) ??
        weekRows[weekRows.length - 1];
      const activeWeekTactics = activeWeekRow
        ? (tacticsByWeek.get(activeWeekRow.id) ?? []).map((t) => ({
            day: DAY_LABELS[t.dayOfWeek],
            dayOfWeek: t.dayOfWeek,
            title: t.title,
            completed: t.completed,
          }))
        : [];

      const selectedJournals = includeAllJournals
        ? journalRows
        : journalRows.slice(0, 14);

      return jsonText({
        today,
        currentWeekNumber,
        cycleDayNumber,
        cycle: {
          title: cycleRow.title,
          goalTitle: cycleRow.goalTitle,
          goalLagTarget: cycleRow.goalLagTarget,
          goalLagCurrent: cycleRow.goalLagCurrent,
          month1Milestone: cycleRow.month1Milestone,
          month2Milestone: cycleRow.month2Milestone,
          month3Milestone: cycleRow.month3Milestone,
          startDate: cycleRow.startDate,
          status: cycleRow.status,
        },
        weeks: weekSummaries,
        activeWeekTactics,
        journals: selectedJournals.map((j) => ({
          date: j.date,
          content: j.content,
        })),
      });
    },
  );

  server.tool(
    "get_habits_and_training",
    "ルーティン（朝・夜）とトレーニングの現状・履歴（読み取り専用）。今日/昨日の達成状況、過去N週間の達成率、項目ごとの累計回数を返します。",
    {
      weeksCount: z
        .number()
        .int()
        .min(1)
        .max(12)
        .optional()
        .describe("遡って集計する週数（デフォルト 4、1〜12）"),
    },
    async ({ weeksCount = 4 }) => {
      const db = getDb();
      const today = getJstToday();
      const yesterday = addDays(today, -1);
      const currentMonday = getMondayOfWeek(today);
      const startMonday = addDays(currentMonday, -(weeksCount - 1) * 7);

      const [habitRows, allLogs] = await Promise.all([
        db
          .select()
          .from(habits)
          .where(eq(habits.active, true))
          .orderBy(asc(habits.kind), asc(habits.sortOrder), asc(habits.id)),
        db.select().from(habitLogs),
      ]);

      const doneSet = new Set(
        allLogs.filter((l) => l.completed).map((l) => `${l.habitId}:${l.date}`),
      );
      const totalCounts = new Map<number, number>();
      for (const l of allLogs) {
        if (!l.completed) continue;
        totalCounts.set(l.habitId, (totalCounts.get(l.habitId) ?? 0) + 1);
      }

      const routines = habitRows.filter(
        (h) => h.kind === "morning" || h.kind === "evening",
      );
      const trainings = habitRows.filter((h) => h.kind === "training");

      const weeklyHistory = [];
      for (let i = 0; i < weeksCount; i++) {
        const ws = addDays(startMonday, i * 7);
        const dates = Array.from({ length: 7 }, (_, d) => addDays(ws, d));
        const we = dates[6];

        let rTotal = 0;
        let rDone = 0;
        let tTotal = 0;
        let tDone = 0;

        for (const d of dates) {
          if (d > today) continue;
          const dow = getDayOfWeek(d);
          for (const r of routines) {
            rTotal += 1;
            if (doneSet.has(`${r.id}:${d}`)) rDone += 1;
          }
          for (const t of trainings) {
            if (!parseDaysOfWeek(t.daysOfWeek).includes(dow)) continue;
            tTotal += 1;
            if (doneSet.has(`${t.id}:${d}`)) tDone += 1;
          }
        }

        weeklyHistory.push({
          weekStart: ws,
          weekEnd: we,
          routineCompleted: rDone,
          routineTotal: rTotal,
          routineScore: computeScore(rDone, rTotal),
          trainingCompleted: tDone,
          trainingTotal: tTotal,
          trainingScore: computeScore(tDone, tTotal),
        });
      }

      return jsonText({
        today,
        yesterday,
        items: habitRows.map((h) => {
          const days = parseDaysOfWeek(h.daysOfWeek);
          return {
            id: h.id,
            kind: h.kind,
            title: h.title,
            daysOfWeek: days.map((d) => DAY_LABELS[d]),
            doneToday: doneSet.has(`${h.id}:${today}`),
            doneYesterday: doneSet.has(`${h.id}:${yesterday}`),
            cumulativeCompletedCount: totalCounts.get(h.id) ?? 0,
          };
        }),
        weeklyHistory,
      });
    },
  );

  server.tool(
    "get_study_summary",
    "学習科目と学習ログのサマリー（読み取り専用）。週目標達成率、累計時間、次にやることメモ、直近の学習ログを返します。",
    {
      subjectId: z
        .number()
        .int()
        .positive()
        .optional()
        .describe("特定科目のみに絞り込む場合の科目ID"),
      days: z
        .number()
        .int()
        .min(1)
        .max(90)
        .optional()
        .describe("何日分のログを取得するか（デフォルト 14、1〜90）"),
      limit: z
        .number()
        .int()
        .min(1)
        .max(100)
        .optional()
        .describe("ログ最大件数（デフォルト 40）"),
    },
    async ({ subjectId, days = 14, limit = 40 }) => {
      const db = getDb();
      const today = getJstToday();
      const monday = getMondayOfWeek(today);
      const weekDates = new Set(
        Array.from({ length: 7 }, (_, i) => addDays(monday, i)),
      );
      const sinceDate = addDays(today, -(days - 1));

      const [subjectRows, totalRows, allRecentLogs] = await Promise.all([
        db
          .select()
          .from(studySubjects)
          .where(eq(studySubjects.active, true))
          .orderBy(asc(studySubjects.sortOrder), asc(studySubjects.id)),
        db
          .select({
            subjectId: studyLogs.subjectId,
            totalMinutes: sql<number>`coalesce(sum(${studyLogs.minutes}), 0)::int`,
          })
          .from(studyLogs)
          .groupBy(studyLogs.subjectId),
        db
          .select()
          .from(studyLogs)
          .orderBy(desc(studyLogs.date), desc(studyLogs.createdAt))
          .limit(200),
      ]);

      const totalMap = new Map(
        totalRows.map((r) => [r.subjectId, r.totalMinutes]),
      );
      const subjectMap = new Map(subjectRows.map((s) => [s.id, s]));

      const weekMinutesBySubject = new Map<number, number>();
      for (const log of allRecentLogs) {
        if (!weekDates.has(log.date)) continue;
        weekMinutesBySubject.set(
          log.subjectId,
          (weekMinutesBySubject.get(log.subjectId) ?? 0) + log.minutes,
        );
      }

      const subjectsOut = subjectRows
        .filter((s) => (subjectId ? s.id === subjectId : true))
        .map((s) => {
          const weekMinutes = weekMinutesBySubject.get(s.id) ?? 0;
          const totalMinutes = totalMap.get(s.id) ?? 0;
          return {
            id: s.id,
            title: s.title,
            weeklyGoalMinutes: s.weeklyGoalMinutes,
            weekMinutes,
            weekFormatted: formatMinutes(weekMinutes),
            weekGoalScore:
              s.weeklyGoalMinutes > 0
                ? Math.round((weekMinutes / s.weeklyGoalMinutes) * 100)
                : 0,
            totalMinutes,
            totalFormatted: formatMinutes(totalMinutes),
            nextNote: s.nextNote,
          };
        });

      const filteredLogs = allRecentLogs
        .filter((l) => l.date >= sinceDate)
        .filter((l) => (subjectId ? l.subjectId === subjectId : true))
        .slice(0, limit)
        .map((l) => ({
          id: l.id,
          date: l.date,
          subjectId: l.subjectId,
          subjectTitle: subjectMap.get(l.subjectId)?.title ?? "削除済み科目",
          minutes: l.minutes,
          memo: l.memo,
          nextNote: l.nextNote,
        }));

      const totalWeekMinutes = subjectsOut.reduce(
        (sum, s) => sum + s.weekMinutes,
        0,
      );
      const totalGoalMinutes = subjectsOut.reduce(
        (sum, s) => sum + Math.max(0, s.weeklyGoalMinutes),
        0,
      );

      return jsonText({
        today,
        sinceDate,
        weekSummary: {
          totalMinutes: totalWeekMinutes,
          totalFormatted: formatMinutes(totalWeekMinutes),
          goalMinutes: totalGoalMinutes,
          goalFormatted: formatMinutes(totalGoalMinutes),
          score:
            totalGoalMinutes > 0
              ? Math.round((totalWeekMinutes / totalGoalMinutes) * 100)
              : 0,
        },
        subjects: subjectsOut,
        logs: filteredLogs,
      });
    },
  );

  // -------------------------------------------------------------------------
  // TASKS READ + WRITE TOOLS (5)
  // -------------------------------------------------------------------------

  server.tool(
    "list_tasks",
    "雑多タスク一覧を取得します（フィルタ可）。",
    {
      status: z
        .enum(["incomplete", "completed", "all"])
        .optional()
        .describe("デフォルト incomplete"),
      priority: z.enum(["high", "medium", "low"]).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    },
    async ({ status = "incomplete", priority, limit = 50 }) => {
      const db = getDb();
      const conditions = [];
      if (status === "incomplete") conditions.push(eq(tasks.completed, false));
      if (status === "completed") conditions.push(eq(tasks.completed, true));
      if (priority) conditions.push(eq(tasks.priority, priority));

      const rows =
        conditions.length > 0
          ? await db
              .select()
              .from(tasks)
              .where(and(...conditions))
          : await db.select().from(tasks);

      const sorted = rows
        .sort((a, b) => {
          if (a.completed !== b.completed) return a.completed ? 1 : -1;
          const pr = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
          if (pr !== 0) return pr;
          const ad = a.dueDate ?? "9999-99-99";
          const bd = b.dueDate ?? "9999-99-99";
          if (ad !== bd) return ad.localeCompare(bd);
          return (a.dueHour ?? 99) - (b.dueHour ?? 99) || a.id - b.id;
        })
        .slice(0, limit);

      return jsonText({
        today: getJstToday(),
        count: sorted.length,
        tasks: sorted.map(toTaskOutput),
      });
    },
  );

  server.tool(
    "add_task",
    "雑多タスクを1件追加します（Sprint12 で書き込み可能なのはタスクのみ）。",
    {
      title: z.string().min(1).describe("タスク名"),
      priority: z
        .enum(["high", "medium", "low"])
        .optional()
        .describe("デフォルト medium"),
      dueDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable()
        .optional()
        .describe("期限日 YYYY-MM-DD (JST)"),
      dueHour: z
        .number()
        .int()
        .min(0)
        .max(23)
        .nullable()
        .optional()
        .describe("期限時刻 0..23 (JST、dueDate 指定時のみ有効)"),
      repeatRule: z
        .enum(["none", "daily", "weekly", "monthly"])
        .optional()
        .describe("繰り返し設定"),
      remindOffsetHours: z
        .number()
        .int()
        .min(0)
        .max(168)
        .nullable()
        .optional()
        .describe("何時間前に通知するか（0=同時刻, 1, 3, 24 など）"),
    },
    async ({
      title,
      priority = "medium",
      dueDate = null,
      dueHour = null,
      repeatRule = "none",
      remindOffsetHours = null,
    }) => {
      const trimmed = title.trim();
      if (!trimmed) return errorText("title is required");

      const db = getDb();
      const normalizedDueDate = dueDate ?? null;
      const [created] = await db
        .insert(tasks)
        .values({
          title: trimmed,
          priority,
          dueDate: normalizedDueDate,
          dueHour: normalizedDueDate ? (dueHour ?? null) : null,
          repeatRule,
          remindOffsetHours: normalizedDueDate
            ? (remindOffsetHours ?? null)
            : null,
          remindedAt: null,
          completed: false,
          completedAt: null,
        })
        .returning();

      return jsonText({ task: toTaskOutput(created) });
    },
  );

  server.tool(
    "update_task",
    "雑多タスクの内容を更新します。日時やリマインド設定を変更した場合は通知済みフラグを自動リセットします。",
    {
      id: z.number().int().positive(),
      title: z.string().min(1).optional(),
      priority: z.enum(["high", "medium", "low"]).optional(),
      dueDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable()
        .optional(),
      dueHour: z.number().int().min(0).max(23).nullable().optional(),
      repeatRule: z.enum(["none", "daily", "weekly", "monthly"]).optional(),
      remindOffsetHours: z.number().int().min(0).max(168).nullable().optional(),
    },
    async ({
      id,
      title,
      priority,
      dueDate,
      dueHour,
      repeatRule,
      remindOffsetHours,
    }) => {
      const db = getDb();
      const [existing] = await db
        .select()
        .from(tasks)
        .where(eq(tasks.id, id))
        .limit(1);
      if (!existing) return errorText(`Task ${id} not found`);

      const updates: Partial<typeof tasks.$inferInsert> = {};
      let scheduleChanged = false;

      if (typeof title === "string" && title.trim()) {
        updates.title = title.trim();
      }
      if (priority !== undefined) {
        updates.priority = priority;
      }
      if (dueDate !== undefined) {
        updates.dueDate = dueDate;
        scheduleChanged = true;
        if (dueDate === null) {
          updates.dueHour = null;
          updates.remindOffsetHours = null;
        }
      }
      if (dueHour !== undefined && updates.dueDate !== null) {
        updates.dueHour = dueHour;
        scheduleChanged = true;
      }
      if (repeatRule !== undefined) {
        updates.repeatRule = repeatRule;
      }
      if (remindOffsetHours !== undefined && updates.dueDate !== null) {
        updates.remindOffsetHours = remindOffsetHours;
        scheduleChanged = true;
      }
      if (scheduleChanged) {
        updates.remindedAt = null;
      }

      if (Object.keys(updates).length === 0) {
        return errorText("No valid fields to update");
      }

      const [updated] = await db
        .update(tasks)
        .set(updates)
        .where(eq(tasks.id, id))
        .returning();

      return jsonText({ task: toTaskOutput(updated) });
    },
  );

  server.tool(
    "complete_task",
    "雑多タスクを完了（または未完了に戻す）します。繰り返しタスクを完了した場合は次回分のタスクを自動生成します。",
    {
      id: z.number().int().positive(),
      completed: z.boolean().optional().describe("デフォルト true"),
    },
    async ({ id, completed = true }) => {
      const db = getDb();
      const [existing] = await db
        .select()
        .from(tasks)
        .where(eq(tasks.id, id))
        .limit(1);
      if (!existing) return errorText(`Task ${id} not found`);

      const [updated] = await db
        .update(tasks)
        .set({
          completed,
          completedAt: completed ? new Date() : null,
        })
        .where(eq(tasks.id, id))
        .returning();

      let nextTask = null;
      if (!existing.completed && completed && existing.repeatRule !== "none") {
        const baseDate = existing.dueDate ?? getJstToday();
        const targetDue = nextDueDate(baseDate, existing.repeatRule);
        if (targetDue) {
          const [createdNext] = await db
            .insert(tasks)
            .values({
              title: existing.title,
              priority: existing.priority,
              dueDate: targetDue,
              dueHour: existing.dueHour,
              repeatRule: existing.repeatRule,
              remindOffsetHours: existing.remindOffsetHours,
              remindedAt: null,
              completed: false,
              completedAt: null,
            })
            .returning();
          nextTask = toTaskOutput(createdNext);
        }
      }

      return jsonText({
        task: toTaskOutput(updated),
        nextTask,
      });
    },
  );

  server.tool(
    "delete_task",
    "雑多タスクを削除します。",
    {
      id: z.number().int().positive(),
    },
    async ({ id }) => {
      const db = getDb();
      const [deleted] = await db
        .delete(tasks)
        .where(eq(tasks.id, id))
        .returning();
      if (!deleted) return errorText(`Task ${id} not found`);
      return jsonText({ ok: true, deletedId: deleted.id, title: deleted.title });
    },
  );

  return server;
}
