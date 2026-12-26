var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// mcp/server.ts
import { neon } from "@neondatabase/serverless";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  cycles: () => cycles,
  habitLogs: () => habitLogs,
  habits: () => habits,
  journals: () => journals,
  pushSubscriptions: () => pushSubscriptions,
  studyLogs: () => studyLogs,
  studySubjects: () => studySubjects,
  tactics: () => tactics,
  tasks: () => tasks,
  userSettings: () => userSettings,
  weeks: () => weeks
});
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex
} from "drizzle-orm/pg-core";
var cycles = pgTable("cycles", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  goalTitle: text("goal_title").notNull(),
  goalLagTarget: text("goal_lag_target").notNull(),
  goalLagCurrent: text("goal_lag_current").notNull().default(""),
  month1Milestone: text("month1_milestone").notNull().default(""),
  month2Milestone: text("month2_milestone").notNull().default(""),
  month3Milestone: text("month3_milestone").notNull().default(""),
  startDate: text("start_date").notNull(),
  status: text("status", { enum: ["active", "completed"] }).notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});
var weeks = pgTable(
  "weeks",
  {
    id: serial("id").primaryKey(),
    cycleId: integer("cycle_id").notNull().references(() => cycles.id, { onDelete: "cascade" }),
    weekNumber: integer("week_number").notNull(),
    milestone: text("milestone").notNull().default(""),
    reviewNote: text("review_note").notNull().default(""),
    finalScore: integer("final_score"),
    status: text("status", { enum: ["upcoming", "active", "reviewed"] }).notNull().default("upcoming")
  },
  (table) => [
    uniqueIndex("weeks_cycle_week_idx").on(table.cycleId, table.weekNumber)
  ]
);
var tactics = pgTable("tactics", {
  id: serial("id").primaryKey(),
  weekId: integer("week_id").notNull().references(() => weeks.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  dayOfWeek: integer("day_of_week").notNull(),
  // 0 = Mon .. 6 = Sun
  completed: boolean("completed").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});
var journals = pgTable(
  "journals",
  {
    id: serial("id").primaryKey(),
    cycleId: integer("cycle_id").notNull().references(() => cycles.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    // YYYY-MM-DD
    content: text("content").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => [
    uniqueIndex("journals_cycle_date_idx").on(table.cycleId, table.date)
  ]
);
var pushSubscriptions = pgTable("push_subscriptions", {
  id: serial("id").primaryKey(),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  morningEnabled: boolean("morning_enabled").notNull().default(true),
  eveningEnabled: boolean("evening_enabled").notNull().default(true),
  wamEnabled: boolean("wam_enabled").notNull().default(true),
  morningHour: integer("morning_hour").notNull().default(8),
  eveningHour: integer("evening_hour").notNull().default(22),
  wamHour: integer("wam_hour").notNull().default(20),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});
var userSettings = pgTable("user_settings", {
  id: serial("id").primaryKey(),
  birthDate: text("birth_date"),
  // YYYY-MM-DD (nullable until configured)
  lifeExpectancyYears: integer("life_expectancy_years").notNull().default(80),
  showSeconds: boolean("show_seconds").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});
var habits = pgTable("habits", {
  id: serial("id").primaryKey(),
  kind: text("kind", { enum: ["morning", "evening", "training"] }).notNull(),
  title: text("title").notNull(),
  daysOfWeek: text("days_of_week").notNull().default("[0,1,2,3,4,5,6]"),
  // JSON array of 0=Mon..6=Sun
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});
var habitLogs = pgTable(
  "habit_logs",
  {
    id: serial("id").primaryKey(),
    habitId: integer("habit_id").notNull().references(() => habits.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    // YYYY-MM-DD
    completed: boolean("completed").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (table) => [
    uniqueIndex("habit_logs_habit_date_idx").on(table.habitId, table.date)
  ]
);
var tasks = pgTable("tasks", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  priority: text("priority", { enum: ["high", "medium", "low"] }).notNull().default("medium"),
  dueDate: text("due_date"),
  // YYYY-MM-DD (nullable)
  dueHour: integer("due_hour"),
  // 0..23 JST (nullable)
  repeatRule: text("repeat_rule", {
    enum: ["none", "daily", "weekly", "monthly"]
  }).notNull().default("none"),
  remindOffsetHours: integer("remind_offset_hours"),
  // null=off, 0/1/3/24
  remindedAt: timestamp("reminded_at", { withTimezone: true }),
  completed: boolean("completed").notNull().default(false),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});
var studySubjects = pgTable("study_subjects", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  weeklyGoalMinutes: integer("weekly_goal_minutes").notNull().default(180),
  nextNote: text("next_note").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});
var studyLogs = pgTable("study_logs", {
  id: serial("id").primaryKey(),
  subjectId: integer("subject_id").notNull().references(() => studySubjects.id, { onDelete: "cascade" }),
  date: text("date").notNull(),
  // YYYY-MM-DD (JST)
  minutes: integer("minutes").notNull(),
  memo: text("memo").notNull().default(""),
  nextNote: text("next_note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});

// src/lib/dates.ts
var DAY_LABELS = ["\u6708", "\u706B", "\u6C34", "\u6728", "\u91D1", "\u571F", "\u65E5"];
function getJstToday() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(/* @__PURE__ */ new Date());
}
function parseYmdUtc(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function formatYmdUtc(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function addDays(ymd, days) {
  const d = parseYmdUtc(ymd);
  d.setUTCDate(d.getUTCDate() + days);
  return formatYmdUtc(d);
}
function addMonths(ymd, months) {
  const [y, m, d] = ymd.split("-").map(Number);
  const targetMonthIndex = m - 1 + months;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const targetMonth = (targetMonthIndex % 12 + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, lastDay);
  return formatYmdUtc(new Date(Date.UTC(targetYear, targetMonth, clampedDay)));
}
function getDayOfWeek(ymd) {
  const jsDay = parseYmdUtc(ymd).getUTCDay();
  return (jsDay + 6) % 7;
}
function getMondayOfWeek(ymd) {
  const dow = getDayOfWeek(ymd);
  return addDays(ymd, -dow);
}
function getWeekDates(startDate, weekNumber) {
  const week1Monday = getMondayOfWeek(startDate);
  const monday = addDays(week1Monday, (weekNumber - 1) * 7);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}
function diffDays(fromYmd, toYmd) {
  const ms = parseYmdUtc(toYmd).getTime() - parseYmdUtc(fromYmd).getTime();
  return Math.round(ms / 864e5);
}
function getCurrentWeekNumber(startDate, today) {
  const week1Monday = getMondayOfWeek(startDate);
  const todayMonday = getMondayOfWeek(today);
  const weeksElapsed = Math.floor(diffDays(week1Monday, todayMonday) / 7);
  return Math.min(12, Math.max(1, weeksElapsed + 1));
}
function getCycleDayNumber(startDate, today) {
  return diffDays(startDate, today) + 1;
}
function computeScore(completed, total) {
  if (total <= 0)
    return 0;
  return Math.round(completed / total * 100);
}

// src/lib/study.ts
function formatMinutes(totalMinutes) {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  if (hours === 0)
    return `${minutes}\u5206`;
  if (minutes === 0)
    return `${hours}\u6642\u9593`;
  return `${hours}\u6642\u9593${minutes}\u5206`;
}

// mcp/server.ts
var __dirname = path.dirname(fileURLToPath(import.meta.url));
var envPath = path.resolve(__dirname, "../.env.local");
try {
  process.loadEnvFile(envPath);
} catch {
}
var databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.error(`DATABASE_URL is not configured (checked ${envPath}).`);
  process.exit(1);
}
var client = neon(databaseUrl);
var db = drizzle(client, { schema: schema_exports });
var {
  cycles: cycles2,
  weeks: weeks2,
  tactics: tactics2,
  journals: journals2,
  userSettings: userSettings2,
  habits: habits2,
  habitLogs: habitLogs2,
  tasks: tasks2,
  studySubjects: studySubjects2,
  studyLogs: studyLogs2
} = schema_exports;
var PRIORITY_RANK = {
  high: 0,
  medium: 1,
  low: 2
};
function parseDaysOfWeek(raw) {
  const all = [0, 1, 2, 3, 4, 5, 6];
  if (!raw)
    return all;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed))
      return all;
    return Array.from(
      new Set(
        parsed.filter(
          (d) => typeof d === "number" && Number.isInteger(d) && d >= 0 && d <= 6
        )
      )
    ).sort((a, b) => a - b);
  } catch {
    return all;
  }
}
function calcLifeRemaining(birthDate, lifeExpectancyYears) {
  if (!birthDate)
    return null;
  const [y, m, d] = birthDate.split("-").map(Number);
  if (!y || !m || !d)
    return null;
  const targetMs = Date.UTC(y + lifeExpectancyYears, m - 1, d, -9, 0, 0);
  const diffSec = Math.floor((targetMs - Date.now()) / 1e3);
  if (diffSec <= 0) {
    return {
      birthDate,
      lifeExpectancyYears,
      weeks: 0,
      days: 0,
      hours: 0,
      expired: true
    };
  }
  const secPerWeek = 7 * 86400;
  const remWeeks = Math.floor(diffSec / secPerWeek);
  const remDays = Math.floor(diffSec % secPerWeek / 86400);
  const remHours = Math.floor(diffSec % 86400 / 3600);
  return {
    birthDate,
    lifeExpectancyYears,
    weeks: remWeeks,
    days: remDays,
    hours: remHours,
    expired: false
  };
}
function nextDueDate(baseDate, rule) {
  if (rule === "daily")
    return addDays(baseDate, 1);
  if (rule === "weekly")
    return addDays(baseDate, 7);
  if (rule === "monthly")
    return addMonths(baseDate, 1);
  return null;
}
function toTaskOutput(row) {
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
    createdAt: row.createdAt.toISOString()
  };
}
function jsonText(data) {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }]
  };
}
function errorText(message) {
  return {
    content: [{ type: "text", text: message }],
    isError: true
  };
}
var server = new McpServer({
  name: "sprint12",
  version: "1.0.0"
});
server.tool(
  "get_overview",
  "Sprint12 \u306E\u4ECA\u65E5\u306E\u5168\u4F53\u30B5\u30DE\u30EA\u30FC\uFF08\u8AAD\u307F\u53D6\u308A\u5C02\u7528\uFF09\u300212\u9031\u76EE\u6A19/\u30B9\u30B3\u30A2/\u4ECA\u65E5\u6226\u8853\u3001\u7FD2\u6163\u30FB\u30C8\u30EC\u30FC\u30CB\u30F3\u30B0\u9054\u6210\u7387\u3001\u5B66\u7FD2\u6642\u9593\u3001\u96D1\u591A\u30BF\u30B9\u30AF\u4EF6\u6570\u3001\u6B8B\u308A\u5BFF\u547D\u3092\u307E\u3068\u3081\u3066\u8FD4\u3057\u307E\u3059\u3002",
  {},
  async () => {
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
      studyLogRows
    ] = await Promise.all([
      db.select().from(cycles2).orderBy(asc(cycles2.status), desc(cycles2.createdAt)).limit(1),
      db.select().from(userSettings2).orderBy(asc(userSettings2.id)).limit(1),
      db.select().from(habits2).where(eq(habits2.active, true)).orderBy(asc(habits2.sortOrder), asc(habits2.id)),
      db.select().from(habitLogs2).where(inArray(habitLogs2.date, Array.from(/* @__PURE__ */ new Set([...weekDates, yesterday])))),
      db.select().from(tasks2).where(eq(tasks2.completed, false)),
      db.select().from(studySubjects2).where(eq(studySubjects2.active, true)).orderBy(asc(studySubjects2.sortOrder), asc(studySubjects2.id)),
      db.select().from(studyLogs2).where(inArray(studyLogs2.date, weekDates))
    ]);
    let twelveWeek = null;
    if (cycleRow) {
      const weekRows = await db.select().from(weeks2).where(eq(weeks2.cycleId, cycleRow.id)).orderBy(asc(weeks2.weekNumber));
      const currentWeekNumber = getCurrentWeekNumber(cycleRow.startDate, today);
      const cycleDayNumber = getCycleDayNumber(cycleRow.startDate, today);
      const activeWeekRow = weekRows.find((w) => w.weekNumber === currentWeekNumber) ?? weekRows[weekRows.length - 1];
      if (activeWeekRow) {
        const weekTactics = await db.select().from(tactics2).where(eq(tactics2.weekId, activeWeekRow.id)).orderBy(asc(tactics2.dayOfWeek), asc(tactics2.sortOrder), asc(tactics2.id));
        const completedTotal = weekTactics.filter((t) => t.completed).length;
        const todayTactics = weekTactics.filter((t) => t.dayOfWeek === todayDow);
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
            completed: t.completed
          }))
        };
      }
    }
    const doneSet = new Set(
      habitLogRows.filter((l) => l.completed).map((l) => `${l.habitId}:${l.date}`)
    );
    const routines = habitRows.filter(
      (h) => h.kind === "morning" || h.kind === "evening"
    );
    const todayRoutineDone = routines.filter(
      (h) => doneSet.has(`${h.id}:${today}`)
    ).length;
    const trainings = habitRows.filter((h) => h.kind === "training");
    let weekTrainTotal = 0;
    let weekTrainDone = 0;
    for (const d of weekDates) {
      const dow = getDayOfWeek(d);
      for (const t of trainings) {
        const days = parseDaysOfWeek(t.daysOfWeek);
        if (!days.includes(dow))
          continue;
        weekTrainTotal += 1;
        if (doneSet.has(`${t.id}:${d}`))
          weekTrainDone += 1;
      }
    }
    const activeSubjectIds = new Set(subjectRows.map((s) => s.id));
    const weekStudyMinutes = studyLogRows.filter((l) => activeSubjectIds.has(l.subjectId) && weekDateSet.has(l.date)).reduce((sum, l) => sum + l.minutes, 0);
    const todayStudyMinutes = studyLogRows.filter((l) => activeSubjectIds.has(l.subjectId) && l.date === today).reduce((sum, l) => sum + l.minutes, 0);
    const weekStudyGoalMinutes = subjectRows.reduce(
      (sum, s) => sum + Math.max(0, s.weeklyGoalMinutes),
      0
    );
    const highPriorityTasks = taskRows.filter((t) => t.priority === "high");
    const dueTodayOrOverdue = taskRows.filter(
      (t) => t.dueDate && t.dueDate <= today
    );
    const lifeRemaining = settingsRow ? calcLifeRemaining(settingsRow.birthDate, settingsRow.lifeExpectancyYears) : null;
    return jsonText({
      today,
      dayOfWeek: DAY_LABELS[todayDow],
      lifeRemaining,
      twelveWeek,
      routineToday: {
        completed: todayRoutineDone,
        total: routines.length,
        score: computeScore(todayRoutineDone, routines.length)
      },
      trainingThisWeek: {
        completed: weekTrainDone,
        total: weekTrainTotal,
        score: computeScore(weekTrainDone, weekTrainTotal)
      },
      study: {
        todayMinutes: todayStudyMinutes,
        todayFormatted: formatMinutes(todayStudyMinutes),
        weekMinutes: weekStudyMinutes,
        weekFormatted: formatMinutes(weekStudyMinutes),
        weekGoalMinutes: weekStudyGoalMinutes,
        weekGoalFormatted: formatMinutes(weekStudyGoalMinutes),
        weekScore: weekStudyGoalMinutes > 0 ? Math.round(weekStudyMinutes / weekStudyGoalMinutes * 100) : 0
      },
      tasks: {
        incompleteCount: taskRows.length,
        highPriorityCount: highPriorityTasks.length,
        dueTodayOrOverdueCount: dueTodayOrOverdue.length
      }
    });
  }
);
server.tool(
  "get_twelve_week_state",
  "12\u9031\u30B5\u30A4\u30AF\u30EB\u306E\u8A73\u7D30\uFF08\u8AAD\u307F\u53D6\u308A\u5C02\u7528\uFF09\u3002\u76EE\u6A19\u3001\u6708\u5225\u30DE\u30A4\u30EB\u30B9\u30C8\u30FC\u30F3\u3001\u516812\u9031\u306E\u30B9\u30B3\u30A2/\u632F\u308A\u8FD4\u308A\u3001\u4ECA\u9031\u306E\u6226\u8853\u3001\u30B8\u30E3\u30FC\u30CA\u30EB\u3092\u8FD4\u3057\u307E\u3059\u3002WAM\u632F\u308A\u8FD4\u308A\u3084\u8A08\u753B\u306E\u58C1\u6253\u3061\u306B\u4F7F\u3048\u307E\u3059\u3002",
  {
    includeAllJournals: z.boolean().optional().describe("true \u306E\u5834\u5408\u306F\u30B5\u30A4\u30AF\u30EB\u5185\u306E\u5168\u30B8\u30E3\u30FC\u30CA\u30EB\u3092\u8FD4\u3059\uFF08\u30C7\u30D5\u30A9\u30EB\u30C8 false: \u76F4\u8FD114\u4EF6\uFF09")
  },
  async ({ includeAllJournals = false }) => {
    const today = getJstToday();
    const [cycleRow] = await db.select().from(cycles2).orderBy(asc(cycles2.status), desc(cycles2.createdAt)).limit(1);
    if (!cycleRow) {
      return jsonText({ today, cycle: null });
    }
    const [weekRows, journalRows] = await Promise.all([
      db.select().from(weeks2).where(eq(weeks2.cycleId, cycleRow.id)).orderBy(asc(weeks2.weekNumber)),
      db.select().from(journals2).where(eq(journals2.cycleId, cycleRow.id)).orderBy(desc(journals2.date))
    ]);
    const weekIds = weekRows.map((w) => w.id);
    const tacticRows = weekIds.length > 0 ? await db.select().from(tactics2).where(inArray(tactics2.weekId, weekIds)).orderBy(asc(tactics2.dayOfWeek), asc(tactics2.sortOrder), asc(tactics2.id)) : [];
    const tacticsByWeek = /* @__PURE__ */ new Map();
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
      const score = w.status === "reviewed" && w.finalScore !== null ? w.finalScore : computeScore(completed, wt.length);
      return {
        weekNumber: w.weekNumber,
        dateRange: `${dates[0]} \u301C ${dates[6]}`,
        status: w.status,
        milestone: w.milestone,
        score,
        completedTactics: completed,
        totalTactics: wt.length,
        reviewNote: w.reviewNote
      };
    });
    const activeWeekRow = weekRows.find((w) => w.weekNumber === currentWeekNumber) ?? weekRows[weekRows.length - 1];
    const activeWeekTactics = activeWeekRow ? (tacticsByWeek.get(activeWeekRow.id) ?? []).map((t) => ({
      day: DAY_LABELS[t.dayOfWeek],
      dayOfWeek: t.dayOfWeek,
      title: t.title,
      completed: t.completed
    })) : [];
    const selectedJournals = includeAllJournals ? journalRows : journalRows.slice(0, 14);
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
        status: cycleRow.status
      },
      weeks: weekSummaries,
      activeWeekTactics,
      journals: selectedJournals.map((j) => ({
        date: j.date,
        content: j.content
      }))
    });
  }
);
server.tool(
  "get_habits_and_training",
  "\u30EB\u30FC\u30C6\u30A3\u30F3\uFF08\u671D\u30FB\u591C\uFF09\u3068\u30C8\u30EC\u30FC\u30CB\u30F3\u30B0\u306E\u73FE\u72B6\u30FB\u5C65\u6B74\uFF08\u8AAD\u307F\u53D6\u308A\u5C02\u7528\uFF09\u3002\u4ECA\u65E5/\u6628\u65E5\u306E\u9054\u6210\u72B6\u6CC1\u3001\u904E\u53BBN\u9031\u9593\u306E\u9054\u6210\u7387\u3001\u9805\u76EE\u3054\u3068\u306E\u7D2F\u8A08\u56DE\u6570\u3092\u8FD4\u3057\u307E\u3059\u3002",
  {
    weeksCount: z.number().int().min(1).max(12).optional().describe("\u9061\u3063\u3066\u96C6\u8A08\u3059\u308B\u9031\u6570\uFF08\u30C7\u30D5\u30A9\u30EB\u30C8 4\u30011\u301C12\uFF09")
  },
  async ({ weeksCount = 4 }) => {
    const today = getJstToday();
    const yesterday = addDays(today, -1);
    const currentMonday = getMondayOfWeek(today);
    const startMonday = addDays(currentMonday, -(weeksCount - 1) * 7);
    const [habitRows, allLogs] = await Promise.all([
      db.select().from(habits2).where(eq(habits2.active, true)).orderBy(asc(habits2.kind), asc(habits2.sortOrder), asc(habits2.id)),
      db.select().from(habitLogs2)
    ]);
    const doneSet = new Set(
      allLogs.filter((l) => l.completed).map((l) => `${l.habitId}:${l.date}`)
    );
    const totalCounts = /* @__PURE__ */ new Map();
    for (const l of allLogs) {
      if (!l.completed)
        continue;
      totalCounts.set(l.habitId, (totalCounts.get(l.habitId) ?? 0) + 1);
    }
    const routines = habitRows.filter(
      (h) => h.kind === "morning" || h.kind === "evening"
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
        if (d > today)
          continue;
        const dow = getDayOfWeek(d);
        for (const r of routines) {
          rTotal += 1;
          if (doneSet.has(`${r.id}:${d}`))
            rDone += 1;
        }
        for (const t of trainings) {
          if (!parseDaysOfWeek(t.daysOfWeek).includes(dow))
            continue;
          tTotal += 1;
          if (doneSet.has(`${t.id}:${d}`))
            tDone += 1;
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
        trainingScore: computeScore(tDone, tTotal)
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
          cumulativeCompletedCount: totalCounts.get(h.id) ?? 0
        };
      }),
      weeklyHistory
    });
  }
);
server.tool(
  "get_study_summary",
  "\u5B66\u7FD2\u79D1\u76EE\u3068\u5B66\u7FD2\u30ED\u30B0\u306E\u30B5\u30DE\u30EA\u30FC\uFF08\u8AAD\u307F\u53D6\u308A\u5C02\u7528\uFF09\u3002\u9031\u76EE\u6A19\u9054\u6210\u7387\u3001\u7D2F\u8A08\u6642\u9593\u3001\u6B21\u306B\u3084\u308B\u3053\u3068\u30E1\u30E2\u3001\u76F4\u8FD1\u306E\u5B66\u7FD2\u30ED\u30B0\u3092\u8FD4\u3057\u307E\u3059\u3002",
  {
    subjectId: z.number().int().positive().optional().describe("\u7279\u5B9A\u79D1\u76EE\u306E\u307F\u306B\u7D5E\u308A\u8FBC\u3080\u5834\u5408\u306E\u79D1\u76EEID"),
    days: z.number().int().min(1).max(90).optional().describe("\u4F55\u65E5\u5206\u306E\u30ED\u30B0\u3092\u53D6\u5F97\u3059\u308B\u304B\uFF08\u30C7\u30D5\u30A9\u30EB\u30C8 14\u30011\u301C90\uFF09"),
    limit: z.number().int().min(1).max(100).optional().describe("\u30ED\u30B0\u6700\u5927\u4EF6\u6570\uFF08\u30C7\u30D5\u30A9\u30EB\u30C8 40\uFF09")
  },
  async ({ subjectId, days = 14, limit = 40 }) => {
    const today = getJstToday();
    const monday = getMondayOfWeek(today);
    const weekDates = new Set(
      Array.from({ length: 7 }, (_, i) => addDays(monday, i))
    );
    const sinceDate = addDays(today, -(days - 1));
    const [subjectRows, totalRows, allRecentLogs] = await Promise.all([
      db.select().from(studySubjects2).where(eq(studySubjects2.active, true)).orderBy(asc(studySubjects2.sortOrder), asc(studySubjects2.id)),
      db.select({
        subjectId: studyLogs2.subjectId,
        totalMinutes: sql`coalesce(sum(${studyLogs2.minutes}), 0)::int`
      }).from(studyLogs2).groupBy(studyLogs2.subjectId),
      db.select().from(studyLogs2).orderBy(desc(studyLogs2.date), desc(studyLogs2.createdAt)).limit(200)
    ]);
    const totalMap = new Map(totalRows.map((r) => [r.subjectId, r.totalMinutes]));
    const subjectMap = new Map(subjectRows.map((s) => [s.id, s]));
    const weekMinutesBySubject = /* @__PURE__ */ new Map();
    for (const log of allRecentLogs) {
      if (!weekDates.has(log.date))
        continue;
      weekMinutesBySubject.set(
        log.subjectId,
        (weekMinutesBySubject.get(log.subjectId) ?? 0) + log.minutes
      );
    }
    const subjectsOut = subjectRows.filter((s) => subjectId ? s.id === subjectId : true).map((s) => {
      const weekMinutes = weekMinutesBySubject.get(s.id) ?? 0;
      const totalMinutes = totalMap.get(s.id) ?? 0;
      return {
        id: s.id,
        title: s.title,
        weeklyGoalMinutes: s.weeklyGoalMinutes,
        weekMinutes,
        weekFormatted: formatMinutes(weekMinutes),
        weekGoalScore: s.weeklyGoalMinutes > 0 ? Math.round(weekMinutes / s.weeklyGoalMinutes * 100) : 0,
        totalMinutes,
        totalFormatted: formatMinutes(totalMinutes),
        nextNote: s.nextNote
      };
    });
    const filteredLogs = allRecentLogs.filter((l) => l.date >= sinceDate).filter((l) => subjectId ? l.subjectId === subjectId : true).slice(0, limit).map((l) => ({
      id: l.id,
      date: l.date,
      subjectId: l.subjectId,
      subjectTitle: subjectMap.get(l.subjectId)?.title ?? "\u524A\u9664\u6E08\u307F\u79D1\u76EE",
      minutes: l.minutes,
      memo: l.memo,
      nextNote: l.nextNote
    }));
    const totalWeekMinutes = subjectsOut.reduce((sum, s) => sum + s.weekMinutes, 0);
    const totalGoalMinutes = subjectsOut.reduce(
      (sum, s) => sum + Math.max(0, s.weeklyGoalMinutes),
      0
    );
    return jsonText({
      today,
      sinceDate,
      weekSummary: {
        totalMinutes: totalWeekMinutes,
        totalFormatted: formatMinutes(totalWeekMinutes),
        goalMinutes: totalGoalMinutes,
        goalFormatted: formatMinutes(totalGoalMinutes),
        score: totalGoalMinutes > 0 ? Math.round(totalWeekMinutes / totalGoalMinutes * 100) : 0
      },
      subjects: subjectsOut,
      logs: filteredLogs
    });
  }
);
server.tool(
  "list_tasks",
  "\u96D1\u591A\u30BF\u30B9\u30AF\u4E00\u89A7\u3092\u53D6\u5F97\u3057\u307E\u3059\uFF08\u30D5\u30A3\u30EB\u30BF\u53EF\uFF09\u3002",
  {
    status: z.enum(["incomplete", "completed", "all"]).optional().describe("\u30C7\u30D5\u30A9\u30EB\u30C8 incomplete"),
    priority: z.enum(["high", "medium", "low"]).optional(),
    limit: z.number().int().min(1).max(200).optional()
  },
  async ({ status = "incomplete", priority, limit = 50 }) => {
    const conditions = [];
    if (status === "incomplete")
      conditions.push(eq(tasks2.completed, false));
    if (status === "completed")
      conditions.push(eq(tasks2.completed, true));
    if (priority)
      conditions.push(eq(tasks2.priority, priority));
    const rows = conditions.length > 0 ? await db.select().from(tasks2).where(and(...conditions)) : await db.select().from(tasks2);
    const sorted = rows.sort((a, b) => {
      if (a.completed !== b.completed)
        return a.completed ? 1 : -1;
      const pr = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (pr !== 0)
        return pr;
      const ad = a.dueDate ?? "9999-99-99";
      const bd = b.dueDate ?? "9999-99-99";
      if (ad !== bd)
        return ad.localeCompare(bd);
      return (a.dueHour ?? 99) - (b.dueHour ?? 99) || a.id - b.id;
    }).slice(0, limit);
    return jsonText({
      today: getJstToday(),
      count: sorted.length,
      tasks: sorted.map(toTaskOutput)
    });
  }
);
server.tool(
  "add_task",
  "\u96D1\u591A\u30BF\u30B9\u30AF\u30921\u4EF6\u8FFD\u52A0\u3057\u307E\u3059\uFF08Sprint12 \u3067\u66F8\u304D\u8FBC\u307F\u53EF\u80FD\u306A\u306E\u306F\u30BF\u30B9\u30AF\u306E\u307F\uFF09\u3002",
  {
    title: z.string().min(1).describe("\u30BF\u30B9\u30AF\u540D"),
    priority: z.enum(["high", "medium", "low"]).optional().describe("\u30C7\u30D5\u30A9\u30EB\u30C8 medium"),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().describe("\u671F\u9650\u65E5 YYYY-MM-DD (JST)"),
    dueHour: z.number().int().min(0).max(23).nullable().optional().describe("\u671F\u9650\u6642\u523B 0..23 (JST\u3001dueDate \u6307\u5B9A\u6642\u306E\u307F\u6709\u52B9)"),
    repeatRule: z.enum(["none", "daily", "weekly", "monthly"]).optional().describe("\u7E70\u308A\u8FD4\u3057\u8A2D\u5B9A"),
    remindOffsetHours: z.number().int().min(0).max(168).nullable().optional().describe("\u4F55\u6642\u9593\u524D\u306B\u901A\u77E5\u3059\u308B\u304B\uFF080=\u540C\u6642\u523B, 1, 3, 24 \u306A\u3069\uFF09")
  },
  async ({
    title,
    priority = "medium",
    dueDate = null,
    dueHour = null,
    repeatRule = "none",
    remindOffsetHours = null
  }) => {
    const trimmed = title.trim();
    if (!trimmed)
      return errorText("title is required");
    const normalizedDueDate = dueDate ?? null;
    const [created] = await db.insert(tasks2).values({
      title: trimmed,
      priority,
      dueDate: normalizedDueDate,
      dueHour: normalizedDueDate ? dueHour ?? null : null,
      repeatRule,
      remindOffsetHours: normalizedDueDate ? remindOffsetHours ?? null : null,
      remindedAt: null,
      completed: false,
      completedAt: null
    }).returning();
    return jsonText({ task: toTaskOutput(created) });
  }
);
server.tool(
  "update_task",
  "\u96D1\u591A\u30BF\u30B9\u30AF\u306E\u5185\u5BB9\u3092\u66F4\u65B0\u3057\u307E\u3059\u3002\u65E5\u6642\u3084\u30EA\u30DE\u30A4\u30F3\u30C9\u8A2D\u5B9A\u3092\u5909\u66F4\u3057\u305F\u5834\u5408\u306F\u901A\u77E5\u6E08\u307F\u30D5\u30E9\u30B0\u3092\u81EA\u52D5\u30EA\u30BB\u30C3\u30C8\u3057\u307E\u3059\u3002",
  {
    id: z.number().int().positive(),
    title: z.string().min(1).optional(),
    priority: z.enum(["high", "medium", "low"]).optional(),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    dueHour: z.number().int().min(0).max(23).nullable().optional(),
    repeatRule: z.enum(["none", "daily", "weekly", "monthly"]).optional(),
    remindOffsetHours: z.number().int().min(0).max(168).nullable().optional()
  },
  async ({ id, title, priority, dueDate, dueHour, repeatRule, remindOffsetHours }) => {
    const [existing] = await db.select().from(tasks2).where(eq(tasks2.id, id)).limit(1);
    if (!existing)
      return errorText(`Task ${id} not found`);
    const updates = {};
    let scheduleChanged = false;
    if (typeof title === "string" && title.trim()) {
      updates.title = title.trim();
    }
    if (priority !== void 0) {
      updates.priority = priority;
    }
    if (dueDate !== void 0) {
      updates.dueDate = dueDate;
      scheduleChanged = true;
      if (dueDate === null) {
        updates.dueHour = null;
        updates.remindOffsetHours = null;
      }
    }
    if (dueHour !== void 0 && updates.dueDate !== null) {
      updates.dueHour = dueHour;
      scheduleChanged = true;
    }
    if (repeatRule !== void 0) {
      updates.repeatRule = repeatRule;
    }
    if (remindOffsetHours !== void 0 && updates.dueDate !== null) {
      updates.remindOffsetHours = remindOffsetHours;
      scheduleChanged = true;
    }
    if (scheduleChanged) {
      updates.remindedAt = null;
    }
    if (Object.keys(updates).length === 0) {
      return errorText("No valid fields to update");
    }
    const [updated] = await db.update(tasks2).set(updates).where(eq(tasks2.id, id)).returning();
    return jsonText({ task: toTaskOutput(updated) });
  }
);
server.tool(
  "complete_task",
  "\u96D1\u591A\u30BF\u30B9\u30AF\u3092\u5B8C\u4E86\uFF08\u307E\u305F\u306F\u672A\u5B8C\u4E86\u306B\u623B\u3059\uFF09\u3057\u307E\u3059\u3002\u7E70\u308A\u8FD4\u3057\u30BF\u30B9\u30AF\u3092\u5B8C\u4E86\u3057\u305F\u5834\u5408\u306F\u6B21\u56DE\u5206\u306E\u30BF\u30B9\u30AF\u3092\u81EA\u52D5\u751F\u6210\u3057\u307E\u3059\u3002",
  {
    id: z.number().int().positive(),
    completed: z.boolean().optional().describe("\u30C7\u30D5\u30A9\u30EB\u30C8 true")
  },
  async ({ id, completed = true }) => {
    const [existing] = await db.select().from(tasks2).where(eq(tasks2.id, id)).limit(1);
    if (!existing)
      return errorText(`Task ${id} not found`);
    const [updated] = await db.update(tasks2).set({
      completed,
      completedAt: completed ? /* @__PURE__ */ new Date() : null
    }).where(eq(tasks2.id, id)).returning();
    let nextTask = null;
    if (!existing.completed && completed && existing.repeatRule !== "none") {
      const baseDate = existing.dueDate ?? getJstToday();
      const targetDue = nextDueDate(baseDate, existing.repeatRule);
      if (targetDue) {
        const [createdNext] = await db.insert(tasks2).values({
          title: existing.title,
          priority: existing.priority,
          dueDate: targetDue,
          dueHour: existing.dueHour,
          repeatRule: existing.repeatRule,
          remindOffsetHours: existing.remindOffsetHours,
          remindedAt: null,
          completed: false,
          completedAt: null
        }).returning();
        nextTask = toTaskOutput(createdNext);
      }
    }
    return jsonText({
      task: toTaskOutput(updated),
      nextTask
    });
  }
);
server.tool(
  "delete_task",
  "\u96D1\u591A\u30BF\u30B9\u30AF\u3092\u524A\u9664\u3057\u307E\u3059\u3002",
  {
    id: z.number().int().positive()
  },
  async ({ id }) => {
    const [deleted] = await db.delete(tasks2).where(eq(tasks2.id, id)).returning();
    if (!deleted)
      return errorText(`Task ${id} not found`);
    return jsonText({ ok: true, deletedId: deleted.id, title: deleted.title });
  }
);
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
main().catch((err) => {
  console.error("Sprint12 MCP server error:", err);
  process.exit(1);
});
