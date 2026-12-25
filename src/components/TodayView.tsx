"use client";

import { useEffect, useState } from "react";
import {
  ArrowRightLeft,
  CheckCircle2,
  Circle,
  Plus,
  Save,
  Target,
} from "lucide-react";
import { addDays, DAY_LABELS, formatShortDate, getJstHour, getMondayOfWeek } from "@/lib/dates";
import {
  computeDayRoutineStats,
  computeWeekTrainingStats,
  isHabitCompleted,
  isHabitScheduledOnDay,
} from "@/lib/habits";
import {
  computeWeekStudyStats,
  formatMinutes,
  formatMinutesCompact,
} from "@/lib/study";
import { sortTasks } from "@/lib/state-cache";
import type {
  CycleDto,
  HabitDto,
  HabitLogDto,
  JournalDto,
  StudyLogDto,
  StudySubjectDto,
  TacticDto,
  TaskDto,
  TaskPriority,
  TaskRepeatRule,
  WeekSummaryDto,
} from "@/types/sprint";
import { YesterdayRecoveryBanner } from "./YesterdayRecoveryBanner";

type CockpitPane =
  | "tactics"
  | "routine"
  | "training"
  | "tasks"
  | "study"
  | "journal";
type RoutineFilter = "morning" | "evening" | "yesterday";

interface TodayViewProps {
  cycle: CycleDto;
  activeWeek: WeekSummaryDto;
  tactics: TacticDto[];
  today: string;
  yesterday: string;
  todayDayOfWeek: number;
  cycleDayNumber: number;
  todayJournal: JournalDto | null;
  yesterdayJournal: JournalDto | null;
  habits: HabitDto[];
  habitLogs: HabitLogDto[];
  tasks: TaskDto[];
  studySubjects: StudySubjectDto[];
  studyLogs: StudyLogDto[];
  onToggleTactic: (tactic: TacticDto) => Promise<void>;
  onMoveTacticDay: (tacticId: number, newDay: number) => Promise<void>;
  onMoveTacticsToToday: (tacticIds: number[]) => Promise<void>;
  onAddTactic: (title: string, daysOfWeek: number[]) => Promise<void>;
  onSaveJournal: (date: string, content: string) => Promise<void>;
  onToggleHabitLog: (
    habitId: number,
    date: string,
    nextCompleted: boolean,
  ) => Promise<void>;
  onToggleTask: (task: TaskDto) => Promise<void>;
  onAddTask: (payload: {
    title: string;
    priority: TaskPriority;
    dueDate: string | null;
    dueHour: number | null;
    repeatRule: TaskRepeatRule;
    remindOffsetHours: number | null;
  }) => Promise<void>;
  onOpenHabitsTab: () => void;
  onOpenTasksTab: () => void;
  onOpenStudyTab: () => void;
}

export function TodayView({
  cycle,
  activeWeek,
  tactics,
  today,
  yesterday,
  todayDayOfWeek,
  cycleDayNumber,
  todayJournal,
  yesterdayJournal,
  habits,
  habitLogs,
  tasks,
  studySubjects,
  studyLogs,
  onToggleTactic,
  onMoveTacticDay,
  onMoveTacticsToToday,
  onAddTactic,
  onSaveJournal,
  onToggleHabitLog,
  onToggleTask,
  onAddTask,
  onOpenHabitsTab,
  onOpenTasksTab,
  onOpenStudyTab,
}: TodayViewProps) {
  const [pane, setPane] = useState<CockpitPane>("tactics");
  const [routineFilter, setRoutineFilter] = useState<RoutineFilter>("morning");
  const [trainingDay, setTrainingDay] = useState<"today" | "yesterday">(
    "today",
  );

  const [newTitle, setNewTitle] = useState("");
  const [adding, setAdding] = useState(false);
  const [movingId, setMovingId] = useState<number | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [addingTask, setAddingTask] = useState(false);

  const [journalText, setJournalText] = useState(todayJournal?.content ?? "");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">(
    "idle",
  );

  useEffect(() => {
    setRoutineFilter(getJstHour() < 15 ? "morning" : "evening");
  }, []);

  useEffect(() => {
    setJournalText(todayJournal?.content ?? "");
    setSaveStatus("idle");
  }, [todayJournal?.id, todayJournal?.content, today]);

  const todayTactics = tactics.filter((t) => t.dayOfWeek === todayDayOfWeek);
  const remainingDays = 7 - todayDayOfWeek;

  const routineStats = computeDayRoutineStats(habits, habitLogs, today);
  const thisMonday = getMondayOfWeek(today);
  const calendarWeekDates = Array.from({ length: 7 }, (_, i) =>
    addDays(thisMonday, i),
  );
  const weekTrainingStats = computeWeekTrainingStats(
    habits,
    habitLogs,
    calendarWeekDates,
  );
  const trainingDate = trainingDay === "today" ? today : yesterday;
  const trainingDow =
    trainingDay === "today" ? todayDayOfWeek : (todayDayOfWeek + 6) % 7;
  const scheduledTrainings = habits.filter(
    (h) => h.kind === "training" && isHabitScheduledOnDay(h, trainingDow),
  );
  const todayScheduledTrainings = habits.filter(
    (h) => h.kind === "training" && isHabitScheduledOnDay(h, todayDayOfWeek),
  );
  const todayTrainingDone = todayScheduledTrainings.filter((h) =>
    isHabitCompleted(habitLogs, h.id, today),
  ).length;

  const morningRoutines = habits.filter((h) => h.kind === "morning");
  const eveningRoutines = habits.filter((h) => h.kind === "evening");
  const allRoutines = [...morningRoutines, ...eveningRoutines];

  const sortedIncompleteTasks = sortTasks(tasks).filter((t) => !t.completed);
  const priorityOrDueTasks = sortedIncompleteTasks.filter(
    (t) => t.priority === "high" || (t.dueDate && t.dueDate <= today),
  );
  const cockpitTasks = (
    priorityOrDueTasks.length > 0 ? priorityOrDueTasks : sortedIncompleteTasks
  ).slice(0, 6);

  const studyWeekStats = computeWeekStudyStats(
    studySubjects,
    studyLogs,
    calendarWeekDates,
  );
  const studySubjectMap = new Map(studySubjects.map((s) => [s.id, s]));
  const todayStudyMinutes = studyLogs
    .filter(
      (l) =>
        l.date === today && studySubjects.some((s) => s.id === l.subjectId),
    )
    .reduce((sum, l) => sum + l.minutes, 0);
  const recentStudyLogs = studyLogs
    .filter((l) => studySubjects.some((s) => s.id === l.subjectId))
    .slice(0, 3);

  const journalHasContent = Boolean(
    todayJournal && todayJournal.content.trim().length > 0,
  );

  async function handleQuickAddTask(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newTaskTitle.trim();
    if (!trimmed) return;
    setAddingTask(true);
    try {
      await onAddTask({
        title: trimmed,
        priority: "high",
        dueDate: today,
        dueHour: null,
        repeatRule: "none",
        remindOffsetHours: null,
      });
      setNewTaskTitle("");
    } finally {
      setAddingTask(false);
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    setAdding(true);
    try {
      await onAddTactic(trimmed, [todayDayOfWeek]);
      setNewTitle("");
    } finally {
      setAdding(false);
    }
  }

  async function handleSaveJournal() {
    setSaveStatus("saving");
    try {
      await onSaveJournal(today, journalText);
      setSaveStatus("saved");
    } catch {
      setSaveStatus("idle");
    }
  }

  const tiles: {
    key: CockpitPane;
    label: string;
    value: string;
    sub: string;
    tone: string;
  }[] = [
    {
      key: "tactics",
      label: "12週",
      value: `${activeWeek.score}%`,
      sub: `${todayTactics.filter((t) => t.completed).length}/${todayTactics.length}`,
      tone:
        activeWeek.score >= 85 ? "text-emerald-600" : "text-indigo-700",
    },
    {
      key: "routine",
      label: "習慣",
      value: routineStats.total > 0 ? `${routineStats.score}%` : "—",
      sub: `${routineStats.completed}/${routineStats.total}`,
      tone:
        routineStats.total > 0 && routineStats.score === 100
          ? "text-emerald-600"
          : "text-slate-900",
    },
    {
      key: "training",
      label: "トレ",
      value:
        todayScheduledTrainings.length > 0
          ? `${todayTrainingDone}/${todayScheduledTrainings.length}`
          : weekTrainingStats.total > 0
            ? `${weekTrainingStats.score}%`
            : "休",
      sub:
        weekTrainingStats.total > 0 ? `週${weekTrainingStats.score}%` : "0件",
      tone:
        todayScheduledTrainings.length > 0 &&
        todayTrainingDone === todayScheduledTrainings.length
          ? "text-emerald-600"
          : "text-slate-900",
    },
    {
      key: "tasks",
      label: "タスク",
      value: String(sortedIncompleteTasks.length),
      sub: `優先${priorityOrDueTasks.length}`,
      tone:
        priorityOrDueTasks.length > 0 ? "text-rose-600" : "text-slate-900",
    },
    {
      key: "study",
      label: "勉強",
      value: formatMinutesCompact(todayStudyMinutes),
      sub:
        studyWeekStats.goalMinutes > 0
          ? `週${studyWeekStats.rawScore}%`
          : formatMinutesCompact(studyWeekStats.totalMinutes),
      tone:
        studyWeekStats.goalMinutes > 0 && studyWeekStats.rawScore >= 100
          ? "text-emerald-600"
          : todayStudyMinutes > 0
            ? "text-indigo-700"
            : "text-slate-900",
    },
    {
      key: "journal",
      label: "日誌",
      value: journalHasContent ? "済" : "未",
      sub: formatShortDate(today).split(" ")[0],
      tone: journalHasContent ? "text-emerald-600" : "text-amber-600",
    },
  ];

  const renderJournalCard = () => (
    <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-900">今日のジャーナル</h2>
        <span className="text-[11px] font-medium text-slate-500">
          {saveStatus === "saving"
            ? "保存中..."
            : saveStatus === "saved" || journalHasContent
              ? "保存済み"
              : "未保存"}
        </span>
      </div>

      <textarea
        value={journalText}
        onChange={(e) => {
          setJournalText(e.target.value);
          if (saveStatus === "saved") setSaveStatus("idle");
        }}
        rows={7}
        placeholder="今日やること、気づき、できたこと、詰まったことなどを自由に記録..."
        className="w-full flex-1 resize-none rounded-xl border border-slate-300 bg-slate-50/40 p-3 text-sm leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
      />

      <div className="mt-2.5 flex items-center justify-between gap-3">
        <p className="text-[11px] text-slate-400">
          WAMで今週分を見返せます
        </p>
        <button
          type="button"
          onClick={handleSaveJournal}
          disabled={saveStatus === "saving"}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white transition hover:bg-indigo-700 active:scale-95 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          <span>保存</span>
        </button>
      </div>
    </section>
  );

  return (
    <div className="space-y-3">
      {/* Compact Goal Strip */}
      <section className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
              W{String(activeWeek.weekNumber).padStart(2, "0")}
            </span>
            <span className="shrink-0 text-[11px] font-bold text-indigo-700 tabular-nums">
              {cycleDayNumber < 1
                ? `あと${1 - cycleDayNumber}日`
                : `Day ${Math.min(84, cycleDayNumber)}/84`}
            </span>
            <span className="text-[11px] text-slate-400">
              {formatShortDate(today)}・残{remainingDays}日
            </span>
          </div>
          <span className="hidden truncate text-[11px] font-medium text-slate-500 sm:inline">
            {cycle.title}
          </span>
        </div>

        <div className="mt-1.5 flex items-center gap-1.5">
          <Target className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
          <p className="truncate text-sm font-bold text-slate-900">
            {cycle.goalTitle}
          </p>
        </div>

        {/* Thin 12-week execution bar with 85% marker */}
        <div className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              activeWeek.score >= 85 ? "bg-emerald-500" : "bg-indigo-600"
            }`}
            style={{ width: `${Math.max(0, Math.min(100, activeWeek.score))}%` }}
          />
          <div
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-0.5 bg-slate-900/40"
            style={{ left: "85%" }}
          />
        </div>
      </section>

      {/* 6-Tile Progress Switcher (0ms view switch, zero scroll on mobile) */}
      <div className="grid grid-cols-3 gap-1 sm:grid-cols-6 sm:gap-2">
        {tiles.map((t) => {
          const active = pane === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setPane(t.key)}
              className={`rounded-xl border px-2 py-1.5 text-center transition active:scale-95 sm:px-3 sm:py-2.5 ${
                active
                  ? "border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/20"
                  : "border-slate-200 bg-white hover:bg-slate-50"
              }`}
            >
              <p className="text-[10px] font-bold text-slate-500 sm:text-xs">
                {t.label}
              </p>
              <p
                className={`mt-0.5 text-sm font-bold tabular-nums sm:text-lg ${t.tone}`}
              >
                {t.value}
              </p>
              <p className="text-[10px] font-medium text-slate-400 tabular-nums">
                {t.sub}
              </p>
            </button>
          );
        })}
      </div>

      {/* Yesterday Recovery Banner (shown cleanly on tactics pane) */}
      {pane === "tactics" && (
        <YesterdayRecoveryBanner
          cycleId={cycle.id}
          cycleStartDate={cycle.startDate}
          today={today}
          yesterday={yesterday}
          todayDayOfWeek={todayDayOfWeek}
          yesterdayJournal={yesterdayJournal}
          tactics={tactics}
          onSaveJournal={onSaveJournal}
          onMoveTacticsToToday={onMoveTacticsToToday}
        />
      )}

      {/* Main Content Area: 1 pane on mobile, 2 columns on PC */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Selected Active Pane */}
        {pane === "tactics" && (
          <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                今日の12週戦術（{DAY_LABELS[todayDayOfWeek]}曜）
              </h2>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                {todayTactics.filter((t) => t.completed).length}/
                {todayTactics.length}
              </span>
            </div>

            {todayTactics.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
                今日に割り当てられた戦術はまだありません。
              </div>
            ) : (
              <ul className="max-h-[42dvh] space-y-1.5 overflow-y-auto pr-0.5 lg:max-h-none">
                {todayTactics.map((tactic) => {
                  const isMoving = movingId === tactic.id;
                  return (
                    <li
                      key={tactic.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 transition hover:bg-slate-50"
                    >
                      <div className="flex items-center gap-1.5 px-2.5 py-2">
                        <button
                          type="button"
                          onClick={() => onToggleTactic(tactic)}
                          className="flex min-h-9 flex-1 items-center gap-2.5 text-left transition active:scale-[0.98]"
                        >
                          {tactic.completed ? (
                            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                          ) : (
                            <Circle className="h-5 w-5 shrink-0 text-slate-400" />
                          )}
                          <span
                            className={`text-sm font-medium leading-snug ${
                              tactic.completed
                                ? "text-slate-400 line-through"
                                : "text-slate-900"
                            }`}
                          >
                            {tactic.title}
                          </span>
                        </button>

                        <button
                          type="button"
                          title="別の曜日へスライド"
                          onClick={() =>
                            setMovingId(isMoving ? null : tactic.id)
                          }
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition active:scale-95 ${
                            isMoving
                              ? "bg-indigo-100 text-indigo-700"
                              : "text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                          }`}
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {isMoving && (
                        <div className="flex flex-wrap items-center gap-1 border-t border-slate-200 px-2.5 py-1.5">
                          <span className="mr-1 text-[11px] text-slate-500">
                            移動:
                          </span>
                          {DAY_LABELS.map((label, idx) => (
                            <button
                              key={label}
                              type="button"
                              disabled={idx === tactic.dayOfWeek}
                              onClick={async () => {
                                await onMoveTacticDay(tactic.id, idx);
                                setMovingId(null);
                              }}
                              className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition ${
                                idx === tactic.dayOfWeek
                                  ? "bg-slate-200 text-slate-400"
                                  : "bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-indigo-50"
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            <form onSubmit={handleAdd} className="mt-3 flex gap-2">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="今日の戦術を追加..."
                className="min-h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
              <button
                type="submit"
                disabled={adding || !newTitle.trim()}
                className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-95 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                <span>追加</span>
              </button>
            </form>
          </section>
        )}

        {pane === "routine" && (
          <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
                {(
                  [
                    { key: "morning", label: "朝" },
                    { key: "evening", label: "夜" },
                    { key: "yesterday", label: "昨日" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setRoutineFilter(item.key)}
                    className={`rounded-md px-2.5 py-1 transition ${
                      routineFilter === item.key
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-500"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onOpenHabitsTab}
                className="text-[11px] font-semibold text-indigo-600 hover:underline"
              >
                編集・履歴 →
              </button>
            </div>

            {(() => {
              const targetDate =
                routineFilter === "yesterday" ? yesterday : today;
              const list =
                routineFilter === "morning"
                  ? morningRoutines
                  : routineFilter === "evening"
                    ? eveningRoutines
                    : allRoutines;

              if (list.length === 0) {
                return (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
                    ルーティンが未登録です。「習慣」タブから追加できます。
                  </div>
                );
              }

              return (
                <ul className="max-h-[45dvh] space-y-1.5 overflow-y-auto pr-0.5 lg:max-h-none">
                  {list.map((h, idx) => {
                    const done = isHabitCompleted(habitLogs, h.id, targetDate);
                    return (
                      <li key={h.id}>
                        <button
                          type="button"
                          onClick={() =>
                            void onToggleHabitLog(h.id, targetDate, !done)
                          }
                          className="flex min-h-10 w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-left transition hover:bg-slate-50 active:scale-[0.98]"
                        >
                          {done ? (
                            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                          ) : (
                            <Circle className="h-5 w-5 shrink-0 text-slate-400" />
                          )}
                          <span
                            className={`flex-1 text-sm font-medium ${
                              done
                                ? "text-slate-400 line-through"
                                : "text-slate-900"
                            }`}
                          >
                            {routineFilter === "yesterday"
                              ? `[${h.kind === "morning" ? "朝" : "夜"}] `
                              : `${idx + 1}. `}
                            {h.title}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              );
            })()}
          </section>
        )}

        {pane === "training" && (
          <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setTrainingDay("today")}
                  className={`rounded-md px-2.5 py-1 transition ${
                    trainingDay === "today"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500"
                  }`}
                >
                  今日
                </button>
                <button
                  type="button"
                  onClick={() => setTrainingDay("yesterday")}
                  className={`rounded-md px-2.5 py-1 transition ${
                    trainingDay === "yesterday"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500"
                  }`}
                >
                  昨日
                </button>
              </div>
              <button
                type="button"
                onClick={onOpenHabitsTab}
                className="text-[11px] font-semibold text-indigo-600 hover:underline"
              >
                メニュー設定 →
              </button>
            </div>

            {scheduledTrainings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
                {trainingDay === "today" ? "今日" : "昨日"}
                のトレーニング予定はありません（休養日または未登録）。
              </div>
            ) : (
              <ul className="space-y-1.5">
                {scheduledTrainings.map((h) => {
                  const done = isHabitCompleted(habitLogs, h.id, trainingDate);
                  return (
                    <li key={h.id}>
                      <button
                        type="button"
                        onClick={() =>
                          void onToggleHabitLog(h.id, trainingDate, !done)
                        }
                        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/30 px-3 py-2 text-left transition hover:bg-emerald-50 active:scale-[0.98]"
                      >
                        {done ? (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                        ) : (
                          <Circle className="h-5 w-5 shrink-0 text-slate-400" />
                        )}
                        <span
                          className={`text-sm font-semibold ${
                            done
                              ? "text-slate-400 line-through"
                              : "text-slate-900"
                          }`}
                        >
                          {h.title}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {pane === "tasks" && (
          <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                優先・今日までのタスク
              </h2>
              <button
                type="button"
                onClick={onOpenTasksTab}
                className="text-[11px] font-semibold text-indigo-600 hover:underline"
              >
                全件・詳細 →
              </button>
            </div>

            {cockpitTasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-xs text-slate-500">
                未完了の優先タスクはありません。
              </div>
            ) : (
              <ul className="max-h-[42dvh] space-y-1.5 overflow-y-auto pr-0.5 lg:max-h-none">
                {cockpitTasks.map((task) => (
                  <li key={task.id}>
                    <button
                      type="button"
                      onClick={() => void onToggleTask(task)}
                      className="flex min-h-10 w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-left transition hover:bg-slate-50 active:scale-[0.98]"
                    >
                      <Circle className="h-5 w-5 shrink-0 text-slate-400" />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">
                        {task.title}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          task.priority === "high"
                            ? "bg-rose-50 text-rose-700"
                            : task.priority === "medium"
                              ? "bg-amber-50 text-amber-700"
                              : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {task.priority === "high"
                          ? "高"
                          : task.priority === "medium"
                            ? "中"
                            : "低"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={handleQuickAddTask} className="mt-3 flex gap-2">
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="高優先タスクを追加..."
                className="min-h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
              <button
                type="submit"
                disabled={addingTask || !newTaskTitle.trim()}
                className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-95 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                <span>追加</span>
              </button>
            </form>
          </section>
        )}

        {pane === "study" && (
          <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                勉強（今日・今週）
              </h2>
              <button
                type="button"
                onClick={onOpenStudyTab}
                className="text-[11px] font-semibold text-indigo-600 hover:underline"
              >
                タイマー・記録 →
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 px-3 py-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">
                  今日: {formatMinutes(todayStudyMinutes)}
                </span>
                <span className="text-sm font-bold tabular-nums text-indigo-700">
                  週 {formatMinutes(studyWeekStats.totalMinutes)}
                  {studyWeekStats.goalMinutes > 0 && (
                    <span className="ml-1 text-[11px] font-medium text-slate-500">
                      / {formatMinutes(studyWeekStats.goalMinutes)}
                    </span>
                  )}
                </span>
              </div>
              {studyWeekStats.goalMinutes > 0 && (
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      studyWeekStats.rawScore >= 100
                        ? "bg-emerald-500"
                        : "bg-indigo-600"
                    }`}
                    style={{ width: `${studyWeekStats.score}%` }}
                  />
                </div>
              )}
            </div>

            <div className="mt-3 flex-1">
              {recentStudyLogs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center text-xs text-slate-500">
                  まだ勉強ログがありません。
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {recentStudyLogs.map((log) => (
                    <li
                      key={log.id}
                      className="rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="shrink-0 font-medium text-slate-400 tabular-nums">
                            {formatShortDate(log.date).split(" ")[0]}
                          </span>
                          <span className="truncate rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                            {studySubjectMap.get(log.subjectId)?.title ?? "科目"}
                          </span>
                        </div>
                        <span className="shrink-0 font-bold tabular-nums text-slate-900">
                          {formatMinutes(log.minutes)}
                        </span>
                      </div>
                      {log.memo && (
                        <p className="mt-0.5 truncate text-[11px] text-slate-600">
                          {log.memo}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenStudyTab}
              className="mt-3 inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-slate-800 active:scale-[0.98]"
            >
              勉強タブでタイマー・記録を開く →
            </button>
          </section>
        )}

        {pane === "journal" && (
          <div className="lg:col-span-2">{renderJournalCard()}</div>
        )}

        {/* On PC, always keep Journal side-by-side when another pane is selected */}
        {pane !== "journal" && (
          <div className="hidden lg:block">{renderJournalCard()}</div>
        )}
      </div>
    </div>
  );
}
