"use client";

import { useState } from "react";
import {
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Pencil,
  Plus,
  Repeat,
  Trash2,
  X,
} from "lucide-react";
import { formatShortDate } from "@/lib/dates";
import { sortTasks } from "@/lib/state-cache";
import type { TaskDto, TaskPriority, TaskRepeatRule } from "@/types/sprint";

type TaskFilter = "all" | "high" | "today" | "done";

const PRIORITY_META: Record<
  TaskPriority,
  { label: string; cls: string; next: TaskPriority }
> = {
  high: {
    label: "高",
    cls: "bg-rose-50 text-rose-700 ring-rose-200",
    next: "medium",
  },
  medium: {
    label: "中",
    cls: "bg-amber-50 text-amber-700 ring-amber-200",
    next: "low",
  },
  low: {
    label: "低",
    cls: "bg-slate-100 text-slate-600 ring-slate-200",
    next: "high",
  },
};

const REPEAT_LABELS: Record<TaskRepeatRule, string> = {
  none: "なし",
  daily: "毎日",
  weekly: "毎週",
  monthly: "毎月",
};

const REMIND_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "通知なし" },
  { value: "0", label: "同時刻" },
  { value: "1", label: "1時間前" },
  { value: "3", label: "3時間前" },
  { value: "24", label: "24時間前" },
];

const HOURS = Array.from({ length: 24 }, (_, i) => i);

interface TasksViewProps {
  tasks: TaskDto[];
  today: string;
  onAddTask: (payload: {
    title: string;
    priority: TaskPriority;
    dueDate: string | null;
    dueHour: number | null;
    repeatRule: TaskRepeatRule;
    remindOffsetHours: number | null;
  }) => Promise<void>;
  onToggleTask: (task: TaskDto) => Promise<void>;
  onUpdateTask: (
    taskId: number,
    payload: Partial<{
      title: string;
      priority: TaskPriority;
      dueDate: string | null;
      dueHour: number | null;
      repeatRule: TaskRepeatRule;
      remindOffsetHours: number | null;
    }>,
  ) => Promise<void>;
  onDeleteTask: (taskId: number) => Promise<void>;
}

export function TasksView({
  tasks,
  today,
  onAddTask,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
}: TasksViewProps) {
  const [filter, setFilter] = useState<TaskFilter>("all");
  const [showOptions, setShowOptions] = useState(false);

  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [dueDate, setDueDate] = useState("");
  const [dueHour, setDueHour] = useState<string>("");
  const [repeatRule, setRepeatRule] = useState<TaskRepeatRule>("none");
  const [remindOffset, setRemindOffset] = useState<string>("");
  const [adding, setAdding] = useState(false);

  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editPriority, setEditPriority] = useState<TaskPriority>("medium");
  const [editDueDate, setEditDueDate] = useState("");
  const [editDueHour, setEditDueHour] = useState("");
  const [editRepeatRule, setEditRepeatRule] = useState<TaskRepeatRule>("none");
  const [editRemindOffset, setEditRemindOffset] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  function startEdit(task: TaskDto) {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditPriority(task.priority);
    setEditDueDate(task.dueDate ?? "");
    setEditDueHour(task.dueHour !== null ? String(task.dueHour) : "");
    setEditRepeatRule(task.repeatRule);
    setEditRemindOffset(
      task.remindOffsetHours !== null ? String(task.remindOffsetHours) : "",
    );
  }

  function cancelEdit() {
    setEditingTaskId(null);
  }

  async function handleSaveEdit(e: React.FormEvent, taskId: number) {
    e.preventDefault();
    const trimmed = editTitle.trim();
    if (!trimmed) return;
    setSavingEdit(true);
    try {
      await onUpdateTask(taskId, {
        title: trimmed,
        priority: editPriority,
        dueDate: editDueDate || null,
        dueHour: editDueDate && editDueHour !== "" ? Number(editDueHour) : null,
        repeatRule: editRepeatRule,
        remindOffsetHours:
          editDueDate && editRemindOffset !== ""
            ? Number(editRemindOffset)
            : null,
      });
      setEditingTaskId(null);
    } finally {
      setSavingEdit(false);
    }
  }

  const sorted = sortTasks(tasks);
  const filtered = sorted.filter((t) => {
    if (filter === "done") return t.completed;
    if (t.completed) return false;
    if (filter === "high") return t.priority === "high";
    if (filter === "today") return Boolean(t.dueDate && t.dueDate <= today);
    return true;
  });

  const incompleteCount = sorted.filter((t) => !t.completed).length;
  const highCount = sorted.filter(
    (t) => !t.completed && t.priority === "high",
  ).length;
  const todayDueCount = sorted.filter(
    (t) => !t.completed && t.dueDate && t.dueDate <= today,
  ).length;
  const doneCount = sorted.filter((t) => t.completed).length;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    setAdding(true);
    try {
      await onAddTask({
        title: trimmed,
        priority,
        dueDate: dueDate || null,
        dueHour: dueDate && dueHour !== "" ? Number(dueHour) : null,
        repeatRule,
        remindOffsetHours:
          dueDate && remindOffset !== "" ? Number(remindOffset) : null,
      });
      setTitle("");
      setDueDate("");
      setDueHour("");
      setRepeatRule("none");
      setRemindOffset("");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Add Task Form */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="雑多タスクを追加..."
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
            <button
              type="submit"
              disabled={adding || !title.trim()}
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-95 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              <span>追加</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500">
                優先:
              </span>
              {(["high", "medium", "low"] as const).map((p) => {
                const active = priority === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ring-1 transition ${
                      active
                        ? `${PRIORITY_META[p].cls} ring-2`
                        : "bg-white text-slate-500 ring-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {PRIORITY_META[p].label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowOptions((prev) => !prev)}
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              {showOptions ? "詳細を閉じる" : "日時・繰返・通知を設定"}
            </button>
          </div>

          {showOptions && (
            <div className="grid gap-2.5 rounded-xl bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-slate-600">
                  期限日
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1 box-border block w-full min-w-0 max-w-full appearance-none rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  時刻（1時間単位）
                </label>
                <select
                  value={dueHour}
                  disabled={!dueDate}
                  onChange={(e) => setDueHour(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none disabled:opacity-50"
                >
                  <option value="">指定なし（9時基準）</option>
                  {HOURS.map((h) => (
                    <option key={h} value={String(h)}>
                      {String(h).padStart(2, "0")}:00
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  繰り返し
                </label>
                <select
                  value={repeatRule}
                  onChange={(e) =>
                    setRepeatRule(e.target.value as TaskRepeatRule)
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none"
                >
                  {(["none", "daily", "weekly", "monthly"] as const).map(
                    (r) => (
                      <option key={r} value={r}>
                        {REPEAT_LABELS[r]}
                      </option>
                    ),
                  )}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600">
                  事前リマインド
                </label>
                <select
                  value={remindOffset}
                  disabled={!dueDate}
                  onChange={(e) => setRemindOffset(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none disabled:opacity-50"
                >
                  {REMIND_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </form>
      </section>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { key: "all", label: `すべて (${incompleteCount})` },
            { key: "high", label: `高優先 (${highCount})` },
            { key: "today", label: `今日まで (${todayDueCount})` },
            { key: "done", label: `完了済 (${doneCount})` },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setFilter(item.key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition active:scale-95 ${
              filter === item.key
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Task List */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">
            該当するタスクはありません
          </p>
        ) : (
          <ul className="space-y-2">
            {filtered.map((task) => {
              const pMeta = PRIORITY_META[task.priority];
              const isOverdue = Boolean(
                !task.completed && task.dueDate && task.dueDate < today,
              );
              const hasDetails = Boolean(
                task.dueDate ||
                  task.repeatRule !== "none" ||
                  task.remindOffsetHours !== null,
              );

              if (editingTaskId === task.id) {
                return (
                  <li
                    key={task.id}
                    className="rounded-xl border border-indigo-200 bg-indigo-50/30 p-3"
                  >
                    <form
                      onSubmit={(e) => void handleSaveEdit(e, task.id)}
                      className="space-y-3"
                    >
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="タスク名..."
                        autoFocus
                        className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                      />

                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500">
                          優先:
                        </span>
                        {(["high", "medium", "low"] as const).map((p) => {
                          const active = editPriority === p;
                          return (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setEditPriority(p)}
                              className={`rounded-lg px-2.5 py-1 text-xs font-bold ring-1 transition ${
                                active
                                  ? `${PRIORITY_META[p].cls} ring-2`
                                  : "bg-white text-slate-500 ring-slate-200 hover:bg-slate-50"
                              }`}
                            >
                              {PRIORITY_META[p].label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid gap-2.5 rounded-xl bg-white/80 p-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="min-w-0">
                          <label className="block text-[11px] font-semibold text-slate-600">
                            期限日
                          </label>
                          <input
                            type="date"
                            value={editDueDate}
                            onChange={(e) => {
                              const next = e.target.value;
                              setEditDueDate(next);
                              if (!next) {
                                setEditDueHour("");
                                setEditRemindOffset("");
                              }
                            }}
                            className="mt-1 box-border block w-full min-w-0 max-w-full appearance-none rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600">
                            時刻（1時間単位）
                          </label>
                          <select
                            value={editDueHour}
                            disabled={!editDueDate}
                            onChange={(e) => setEditDueHour(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none disabled:opacity-50"
                          >
                            <option value="">指定なし（9時基準）</option>
                            {HOURS.map((h) => (
                              <option key={h} value={String(h)}>
                                {String(h).padStart(2, "0")}:00
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600">
                            繰り返し
                          </label>
                          <select
                            value={editRepeatRule}
                            onChange={(e) =>
                              setEditRepeatRule(
                                e.target.value as TaskRepeatRule,
                              )
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none"
                          >
                            {(
                              ["none", "daily", "weekly", "monthly"] as const
                            ).map((r) => (
                              <option key={r} value={r}>
                                {REPEAT_LABELS[r]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600">
                            事前リマインド
                          </label>
                          <select
                            value={editRemindOffset}
                            disabled={!editDueDate}
                            onChange={(e) =>
                              setEditRemindOffset(e.target.value)
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none disabled:opacity-50"
                          >
                            {REMIND_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={cancelEdit}
                          disabled={savingEdit}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>キャンセル</span>
                        </button>
                        <button
                          type="submit"
                          disabled={savingEdit || !editTitle.trim()}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>保存</span>
                        </button>
                      </div>
                    </form>
                  </li>
                );
              }

              return (
                <li
                  key={task.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5"
                >
                  <div
                    className={`flex gap-2 ${
                      hasDetails ? "items-start" : "items-center"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void onToggleTask(task)}
                      className={`flex min-h-9 flex-1 gap-2.5 text-left transition active:scale-[0.98] ${
                        hasDetails ? "items-start pt-0.5" : "items-center"
                      }`}
                    >
                      {task.completed ? (
                        <CheckCircle2
                          className={`h-5 w-5 shrink-0 text-emerald-600 ${
                            hasDetails ? "mt-0.5" : ""
                          }`}
                        />
                      ) : (
                        <Circle
                          className={`h-5 w-5 shrink-0 text-slate-400 ${
                            hasDetails ? "mt-0.5" : ""
                          }`}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium leading-snug ${
                            task.completed
                              ? "text-slate-400 line-through"
                              : "text-slate-900"
                          }`}
                        >
                          {task.title}
                        </p>
                        {hasDetails && (
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            {task.dueDate && (
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  isOverdue ? "text-rose-600" : ""
                                }`}
                              >
                                <Calendar className="h-3 w-3" />
                                {formatShortDate(task.dueDate)}
                                {task.dueHour !== null
                                  ? ` ${String(task.dueHour).padStart(2, "0")}:00`
                                  : ""}
                              </span>
                            )}
                            {task.repeatRule !== "none" && (
                              <span className="inline-flex items-center gap-0.5 text-indigo-600">
                                <Repeat className="h-3 w-3" />
                                {REPEAT_LABELS[task.repeatRule]}
                              </span>
                            )}
                            {task.remindOffsetHours !== null && (
                              <span className="inline-flex items-center gap-0.5 text-slate-500">
                                <Bell className="h-3 w-3" />
                                {task.remindOffsetHours === 0
                                  ? "同時刻"
                                  : `${task.remindOffsetHours}h前`}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      title="優先度を切り替え"
                      onClick={() =>
                        void onUpdateTask(task.id, { priority: pMeta.next })
                      }
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ring-1 transition active:scale-95 ${pMeta.cls}`}
                    >
                      {pMeta.label}
                    </button>

                    <button
                      type="button"
                      aria-label="編集"
                      disabled={task.id < 0}
                      onClick={() => startEdit(task)}
                      className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-30"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      aria-label="削除"
                      onClick={() => void onDeleteTask(task.id)}
                      className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
