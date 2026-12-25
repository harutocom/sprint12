import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const cycles = pgTable("cycles", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  goalTitle: text("goal_title").notNull(),
  goalLagTarget: text("goal_lag_target").notNull(),
  goalLagCurrent: text("goal_lag_current").notNull().default(""),
  month1Milestone: text("month1_milestone").notNull().default(""),
  month2Milestone: text("month2_milestone").notNull().default(""),
  month3Milestone: text("month3_milestone").notNull().default(""),
  startDate: text("start_date").notNull(),
  status: text("status", { enum: ["active", "completed"] })
    .notNull()
    .default("active"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const weeks = pgTable(
  "weeks",
  {
    id: serial("id").primaryKey(),
    cycleId: integer("cycle_id")
      .notNull()
      .references(() => cycles.id, { onDelete: "cascade" }),
    weekNumber: integer("week_number").notNull(),
    milestone: text("milestone").notNull().default(""),
    reviewNote: text("review_note").notNull().default(""),
    finalScore: integer("final_score"),
    status: text("status", { enum: ["upcoming", "active", "reviewed"] })
      .notNull()
      .default("upcoming"),
  },
  (table) => [
    uniqueIndex("weeks_cycle_week_idx").on(table.cycleId, table.weekNumber),
  ],
);

export const tactics = pgTable("tactics", {
  id: serial("id").primaryKey(),
  weekId: integer("week_id")
    .notNull()
    .references(() => weeks.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  dayOfWeek: integer("day_of_week").notNull(), // 0 = Mon .. 6 = Sun
  completed: boolean("completed").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const journals = pgTable(
  "journals",
  {
    id: serial("id").primaryKey(),
    cycleId: integer("cycle_id")
      .notNull()
      .references(() => cycles.id, { onDelete: "cascade" }),
    date: text("date").notNull(), // YYYY-MM-DD
    content: text("content").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("journals_cycle_date_idx").on(table.cycleId, table.date),
  ],
);

export const pushSubscriptions = pgTable("push_subscriptions", {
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
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const userSettings = pgTable("user_settings", {
  id: serial("id").primaryKey(),
  birthDate: text("birth_date"), // YYYY-MM-DD (nullable until configured)
  lifeExpectancyYears: integer("life_expectancy_years").notNull().default(80),
  showSeconds: boolean("show_seconds").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const habits = pgTable("habits", {
  id: serial("id").primaryKey(),
  kind: text("kind", { enum: ["morning", "evening", "training"] }).notNull(),
  title: text("title").notNull(),
  daysOfWeek: text("days_of_week").notNull().default("[0,1,2,3,4,5,6]"), // JSON array of 0=Mon..6=Sun
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const habitLogs = pgTable(
  "habit_logs",
  {
    id: serial("id").primaryKey(),
    habitId: integer("habit_id")
      .notNull()
      .references(() => habits.id, { onDelete: "cascade" }),
    date: text("date").notNull(), // YYYY-MM-DD
    completed: boolean("completed").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("habit_logs_habit_date_idx").on(table.habitId, table.date),
  ],
);

export const tasks = pgTable("tasks", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  priority: text("priority", { enum: ["high", "medium", "low"] })
    .notNull()
    .default("medium"),
  dueDate: text("due_date"), // YYYY-MM-DD (nullable)
  dueHour: integer("due_hour"), // 0..23 JST (nullable)
  repeatRule: text("repeat_rule", {
    enum: ["none", "daily", "weekly", "monthly"],
  })
    .notNull()
    .default("none"),
  remindOffsetHours: integer("remind_offset_hours"), // null=off, 0/1/3/24
  remindedAt: timestamp("reminded_at", { withTimezone: true }),
  completed: boolean("completed").notNull().default(false),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const studySubjects = pgTable("study_subjects", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  weeklyGoalMinutes: integer("weekly_goal_minutes").notNull().default(180),
  nextNote: text("next_note").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const studyLogs = pgTable("study_logs", {
  id: serial("id").primaryKey(),
  subjectId: integer("subject_id")
    .notNull()
    .references(() => studySubjects.id, { onDelete: "cascade" }),
  date: text("date").notNull(), // YYYY-MM-DD (JST)
  minutes: integer("minutes").notNull(),
  memo: text("memo").notNull().default(""),
  nextNote: text("next_note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
