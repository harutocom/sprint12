"use client";

import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Circle,
  Dumbbell,
  History,
  Pencil,
  Plus,
  Repeat,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import { addDays, DAY_LABELS, formatShortDate, getMondayOfWeek } from "@/lib/dates";
import {
  computeDayRoutineStats,
  computeWeekTrainingStats,
  isHabitCompleted,
  isHabitScheduledOnDay,
} from "@/lib/habits";
import type {
  HabitDto,
  HabitHistoryResponse,
  HabitKind,
  HabitLogDto,
} from "@/types/sprint";

type SubTab = "routine" | "training";

interface HabitsViewProps {
  habits: HabitDto[];
  habitLogs: HabitLogDto[];
  today: string;
  yesterday: string;
  todayDayOfWeek: number;
  onToggleHabitLog: (
    habitId: number,
    date: string,
    nextCompleted: boolean,
  ) => Promise<void>;
  onAddHabit: (
    kind: HabitKind,
    title: string,
    daysOfWeek: number[],
  ) => Promise<void>;
  onUpdateHabit: (
    habitId: number,
    payload: Partial<{ title: string; daysOfWeek: number[] }>,
  ) => Promise<void>;
  onDeleteHabit: (habitId: number) => Promise<void>;
  onReorderHabits: (orderedIds: number[]) => Promise<void>;
}

export function HabitsView({
  habits,
  habitLogs,
  today,
  yesterday,
  todayDayOfWeek,
  onToggleHabitLog,
  onAddHabit,
  onUpdateHabit,
  onDeleteHabit,
  onReorderHabits,
}: HabitsViewProps) {
  const [subTab, setSubTab] = useState<SubTab>("routine");
  const [checkDay, setCheckDay] = useState<"today" | "yesterday">("today");
  const [managing, setManaging] = useState(false);
  const [editingHabitId, setEditingHabitId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");

  const [newRoutineKind, setNewRoutineKind] = useState<"morning" | "evening">(
    "morning",
  );
  const [newRoutineTitle, setNewRoutineTitle] = useState("");

  const [newTrainingTitle, setNewTrainingTitle] = useState("");
  const [newTrainingDays, setNewTrainingDays] = useState<number[]>([
    0, 2, 4,
  ]);

  const [history, setHistory] = useState<HabitHistoryResponse | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const targetDate = checkDay === "today" ? today : yesterday;
  const targetDow =
    checkDay === "today" ? todayDayOfWeek : (todayDayOfWeek + 6) % 7;

  const thisMonday = getMondayOfWeek(today);
  const currentWeekDates = Array.from({ length: 7 }, (_, i) =>
    addDays(thisMonday, i),
  );

  const morningHabits = habits.filter((h) => h.kind === "morning");
  const eveningHabits = habits.filter((h) => h.kind === "evening");
  const trainingHabits = habits.filter((h) => h.kind === "training");
  const scheduledTrainingHabits = trainingHabits.filter((h) =>
    isHabitScheduledOnDay(h, targetDow),
  );
  const hasAnyRoutine = morningHabits.length > 0 || eveningHabits.length > 0;

  const routineStats = computeDayRoutineStats(habits, habitLogs, targetDate);
  const trainingStats = computeWeekTrainingStats(
    habits,
    habitLogs,
    currentWeekDates,
  );

  const persistedHabitIds = habits
    .filter((h) => h.id > 0)
    .map((h) => h.id)
    .join(",");
  const completedLogCount = habitLogs.filter((l) => l.completed).length;

  useEffect(() => {
    let cancelled = false;
    async function loadHistory() {
      setLoadingHistory(true);
      try {
        const res = await fetch("/api/habits/history", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as HabitHistoryResponse;
        if (!cancelled) setHistory(data);
      } finally {
        if (!cancelled) setLoadingHistory(false);
      }
    }
    void loadHistory();
    return () => {
      cancelled = true;
    };
  }, [persistedHabitIds, completedLogCount]);

  function moveInList(list: HabitDto[], index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    void onReorderHabits(next.map((h) => h.id));
  }

  function toggleNewTrainingDay(day: number) {
    setNewTrainingDays((prev) =>
      prev.includes(day)
        ? prev.filter((d) => d !== day)
        : [...prev, day].sort((a, b) => a - b),
    );
  }

  function toggleExistingTrainingDay(habit: HabitDto, day: number) {
    const exists = habit.daysOfWeek.includes(day);
    if (exists && habit.daysOfWeek.length === 1) return; // keep at least 1 day
    const nextDays = exists
      ? habit.daysOfWeek.filter((d) => d !== day)
      : [...habit.daysOfWeek, day].sort((a, b) => a - b);
    void onUpdateHabit(habit.id, { daysOfWeek: nextDays });
  }

  function handleAddRoutine(e: React.FormEvent) {
    e.preventDefault();
    if (!newRoutineTitle.trim()) return;
    const title = newRoutineTitle;
    setNewRoutineTitle("");
    void onAddHabit(newRoutineKind, title, [0, 1, 2, 3, 4, 5, 6]);
  }

  function handleAddTraining(e: React.FormEvent) {
    e.preventDefault();
    if (!newTrainingTitle.trim() || newTrainingDays.length === 0) return;
    const title = newTrainingTitle;
    const days = newTrainingDays;
    setNewTrainingTitle("");
    void onAddHabit("training", title, days);
  }

  function startEditHabit(h: HabitDto) {
    setEditingHabitId(h.id);
    setEditTitle(h.title);
  }

  function cancelEditHabit() {
    setEditingHabitId(null);
  }

  function handleSaveHabitTitle(e: React.FormEvent, habitId: number) {
    e.preventDefault();
    const trimmed = editTitle.trim();
    if (!trimmed) return;
    setEditingHabitId(null);
    void onUpdateHabit(habitId, { title: trimmed });
  }

  const totalMap = new Map(
    (history?.totals ?? []).map((t) => [t.habitId, t.completedCount]),
  );

  return (
    <div className="space-y-4">
      {/* Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => {
              setSubTab("routine");
              setManaging(false);
              setEditingHabitId(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition active:scale-95 ${
              subTab === "routine"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
            <span>ルーティン</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab("training");
              setManaging(false);
              setEditingHabitId(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition active:scale-95 ${
              subTab === "training"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Dumbbell className="h-3.5 w-3.5" />
            <span>トレーニング</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setCheckDay("today")}
              className={`rounded-lg px-2.5 py-1 transition ${
                checkDay === "today"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              今日 ({formatShortDate(today)})
            </button>
            <button
              type="button"
              onClick={() => setCheckDay("yesterday")}
              className={`rounded-lg px-2.5 py-1 transition ${
                checkDay === "yesterday"
                  ? "bg-amber-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              昨日
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setManaging((prev) => {
                const next = !prev;
                if (!next) setEditingHabitId(null);
                return next;
              });
            }}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
              managing
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {managing ? (
              <span>完了</span>
            ) : (
              <>
                <Settings className="h-3.5 w-3.5" />
                <span>管理</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ROUTINE TAB */}
      {subTab === "routine" && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sm font-bold text-slate-900">
                {checkDay === "today" ? "今日" : "昨日"}のルーティン達成率
              </p>
              <span className="text-lg font-bold tabular-nums text-indigo-700">
                {routineStats.score}%
                <span className="ml-1.5 text-xs font-medium text-slate-500">
                  ({routineStats.completed}/{routineStats.total})
                </span>
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${routineStats.score}%` }}
              />
            </div>
          </section>

          <div className="grid gap-4 md:grid-cols-2">
            {(
              [
                {
                  kind: "morning" as const,
                  title: "朝ルーティン（毎日・順番あり）",
                  list: morningHabits,
                },
                {
                  kind: "evening" as const,
                  title: "夜ルーティン（毎日・順番あり）",
                  list: eveningHabits,
                },
              ] as const
            ).map((group) => (
              <section
                key={group.kind}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">
                    {group.title}
                  </h2>
                  <span className="text-xs font-medium text-slate-500 tabular-nums">
                    {
                      group.list.filter((h) =>
                        isHabitCompleted(habitLogs, h.id, targetDate),
                      ).length
                    }
                    /{group.list.length}
                  </span>
                </div>

                {group.list.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-400">
                    まだ登録されていません
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {group.list.map((h, idx) => {
                      const done = isHabitCompleted(
                        habitLogs,
                        h.id,
                        targetDate,
                      );

                      if (managing && editingHabitId === h.id) {
                        return (
                          <li
                            key={h.id}
                            className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-2.5"
                          >
                            <form
                              onSubmit={(e) => handleSaveHabitTitle(e, h.id)}
                              className="flex items-center gap-2"
                            >
                              <input
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                autoFocus
                                className="min-h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
                              />
                              <button
                                type="submit"
                                disabled={!editTitle.trim()}
                                aria-label="保存"
                                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={cancelEditHabit}
                                aria-label="キャンセル"
                                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </form>
                          </li>
                        );
                      }

                      if (managing) {
                        return (
                          <li
                            key={h.id}
                            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2"
                          >
                            <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">
                              {idx + 1}. {h.title}
                            </span>

                            {h.id > 0 && (
                              <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 tabular-nums">
                                累計{totalMap.get(h.id) ?? 0}
                              </span>
                            )}

                            <button
                              type="button"
                              aria-label="編集"
                              disabled={h.id < 0}
                              onClick={() => startEditHabit(h)}
                              className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800 disabled:opacity-30"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="上へ"
                              disabled={idx === 0}
                              onClick={() =>
                                void moveInList(group.list, idx, -1)
                              }
                              className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="下へ"
                              disabled={idx === group.list.length - 1}
                              onClick={() =>
                                void moveInList(group.list, idx, 1)
                              }
                              className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="削除"
                              onClick={() => void onDeleteHabit(h.id)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        );
                      }

                      return (
                        <li
                          key={h.id}
                          className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-2.5 py-2"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              void onToggleHabitLog(h.id, targetDate, !done)
                            }
                            className="flex min-h-9 flex-1 items-center gap-2.5 text-left transition active:scale-[0.98]"
                          >
                            {done ? (
                              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                            ) : (
                              <Circle className="h-5 w-5 shrink-0 text-slate-400" />
                            )}
                            <span
                              className={`text-sm font-medium ${
                                done
                                  ? "text-slate-400 line-through"
                                  : "text-slate-900"
                              }`}
                            >
                              {idx + 1}. {h.title}
                            </span>
                          </button>

                          {h.id > 0 && (
                            <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 tabular-nums">
                              累計{totalMap.get(h.id) ?? 0}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {/* Add Routine Form (shown in Manage mode or when empty) */}
          {(managing || !hasAnyRoutine) && (
            <form
              onSubmit={handleAddRoutine}
              className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row"
            >
              <select
                aria-label="時間帯"
                value={newRoutineKind}
                onChange={(e) =>
                  setNewRoutineKind(e.target.value as "morning" | "evening")
                }
                className="min-h-11 rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-700 outline-none"
              >
                <option value="morning">朝</option>
                <option value="evening">夜</option>
              </select>
              <input
                type="text"
                value={newRoutineTitle}
                onChange={(e) => setNewRoutineTitle(e.target.value)}
                placeholder="毎日のルーティンを追加（例：水を飲む・入浴）"
                className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
              <button
                type="submit"
                disabled={!newRoutineTitle.trim()}
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-95 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                <span>追加</span>
              </button>
            </form>
          )}
        </div>
      )}

      {/* TRAINING TAB */}
      {subTab === "training" && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-sm font-bold text-slate-900">
                今週のトレーニング達成率
              </p>
              <span className="text-lg font-bold tabular-nums text-emerald-700">
                {trainingStats.score}%
                <span className="ml-1.5 text-xs font-medium text-slate-500">
                  ({trainingStats.completed}/{trainingStats.total})
                </span>
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${trainingStats.score}%` }}
              />
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                {managing
                  ? `全トレーニングメニュー管理（${trainingHabits.length}件）`
                  : `${checkDay === "today" ? "今日" : "昨日"}のトレーニング（${DAY_LABELS[targetDow]}曜）`}
              </h2>
              {!managing && scheduledTrainingHabits.length > 0 && (
                <span className="text-xs font-medium text-slate-500 tabular-nums">
                  {
                    scheduledTrainingHabits.filter((h) =>
                      isHabitCompleted(habitLogs, h.id, targetDate),
                    ).length
                  }
                  /{scheduledTrainingHabits.length}
                </span>
              )}
            </div>

            {trainingHabits.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-400">
                まだメニューが登録されていません
              </p>
            ) : !managing && scheduledTrainingHabits.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-6 text-center">
                <p className="text-xs font-medium text-slate-500">
                  {checkDay === "today" ? "今日" : "昨日"}（
                  {DAY_LABELS[targetDow]}曜）はオフ日です
                </p>
                <button
                  type="button"
                  onClick={() => setManaging(true)}
                  className="mt-2 text-xs font-semibold text-indigo-600 hover:underline"
                >
                  管理画面で全メニューを見る →
                </button>
              </div>
            ) : !managing ? (
              <ul className="space-y-2">
                {scheduledTrainingHabits.map((h) => {
                  const done = isHabitCompleted(habitLogs, h.id, targetDate);
                  return (
                    <li
                      key={h.id}
                      className="flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/30 px-3 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          void onToggleHabitLog(h.id, targetDate, !done)
                        }
                        className="flex min-h-9 flex-1 items-center gap-2.5 text-left transition active:scale-[0.98]"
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

                      {h.id > 0 && (
                        <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 tabular-nums">
                          累計{totalMap.get(h.id) ?? 0}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <ul className="space-y-2.5">
                {trainingHabits.map((h, idx) => (
                  <li
                    key={h.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                  >
                    {editingHabitId === h.id ? (
                      <form
                        onSubmit={(e) => handleSaveHabitTitle(e, h.id)}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="メニュー名（重さ・回数など）"
                          autoFocus
                          className="min-h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500"
                        />
                        <button
                          type="submit"
                          disabled={!editTitle.trim()}
                          aria-label="保存"
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={cancelEditHabit}
                          aria-label="キャンセル"
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <span className="min-w-0 flex-1 text-sm font-semibold text-slate-900">
                          {h.title}
                        </span>

                        {h.id > 0 && (
                          <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 tabular-nums">
                            累計{totalMap.get(h.id) ?? 0}
                          </span>
                        )}

                        <button
                          type="button"
                          aria-label="編集"
                          disabled={h.id < 0}
                          onClick={() => startEditHabit(h)}
                          className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800 disabled:opacity-30"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="上へ"
                          disabled={idx === 0}
                          onClick={() =>
                            void moveInList(trainingHabits, idx, -1)
                          }
                          className="rounded p-1 text-slate-400 hover:bg-slate-200 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="下へ"
                          disabled={idx === trainingHabits.length - 1}
                          onClick={() =>
                            void moveInList(trainingHabits, idx, 1)
                          }
                          className="rounded p-1 text-slate-400 hover:bg-slate-200 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="削除"
                          onClick={() => void onDeleteHabit(h.id)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-1">
                      {DAY_LABELS.map((label, dayIdx) => {
                        const on = h.daysOfWeek.includes(dayIdx);
                        return (
                          <button
                            key={label}
                            type="button"
                            onClick={() => toggleExistingTrainingDay(h, dayIdx)}
                            className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition ${
                              on
                                ? "bg-emerald-600 text-white"
                                : "bg-white text-slate-400 ring-1 ring-slate-200 hover:text-slate-700"
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Add Training Form (shown in Manage mode or when empty) */}
          {(managing || trainingHabits.length === 0) && (
            <form
              onSubmit={handleAddTraining}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={newTrainingTitle}
                  onChange={(e) => setNewTrainingTitle(e.target.value)}
                  placeholder="トレーニングメニュー（例：上半身 / 脚 / ランニング）"
                  className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
                <button
                  type="submit"
                  disabled={
                    !newTrainingTitle.trim() || newTrainingDays.length === 0
                  }
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-95 disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" />
                  <span>追加</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {DAY_LABELS.map((label, dayIdx) => {
                  const on = newTrainingDays.includes(dayIdx);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleNewTrainingDay(dayIdx)}
                      className={`min-h-8 min-w-9 rounded-lg px-2 text-xs font-bold transition ${
                        on
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </form>
          )}
        </div>
      )}

      {/* Past 4 Weeks History */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <History className="h-4 w-4 text-slate-500" />
          <h2 className="text-sm font-bold text-slate-900">
            過去4週間の達成率ログ
          </h2>
        </div>

        {loadingHistory && !history ? (
          <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {(history?.weeks ?? []).map((w) => (
              <div
                key={w.weekStart}
                className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
              >
                <p className="text-xs font-bold text-slate-700">{w.label}</p>
                <div className="mt-2 space-y-1 text-xs tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">習慣</span>
                    <span className="font-bold text-indigo-700">
                      {w.routineTotal > 0 ? `${w.routineScore}%` : "—"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">トレ</span>
                    <span className="font-bold text-emerald-700">
                      {w.trainingTotal > 0 ? `${w.trainingScore}%` : "—"}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
