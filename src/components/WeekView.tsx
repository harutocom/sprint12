"use client";

import { useState } from "react";
import { CheckCircle2, Circle, Plus, Trash2 } from "lucide-react";
import { DAY_LABELS, formatShortDate, getWeekDates } from "@/lib/dates";
import type { CycleDto, TacticDto, WeekSummaryDto } from "@/types/sprint";
import { ScoreBar } from "./ScoreBar";

interface WeekViewProps {
  cycle: CycleDto;
  activeWeek: WeekSummaryDto;
  tactics: TacticDto[];
  today: string;
  todayDayOfWeek: number;
  onToggleTactic: (tactic: TacticDto) => Promise<void>;
  onMoveTacticDay: (tacticId: number, newDay: number) => Promise<void>;
  onAddTactic: (title: string, daysOfWeek: number[]) => Promise<void>;
  onDeleteTactic: (tacticId: number) => Promise<void>;
}

export function WeekView({
  cycle,
  activeWeek,
  tactics,
  today,
  todayDayOfWeek,
  onToggleTactic,
  onMoveTacticDay,
  onAddTactic,
  onDeleteTactic,
}: WeekViewProps) {
  const [title, setTitle] = useState("");
  const [selectedDays, setSelectedDays] = useState<number[]>([todayDayOfWeek]);
  const [adding, setAdding] = useState(false);
  const [mobileDayFilter, setMobileDayFilter] = useState<number | "all">("all");

  const weekDates = getWeekDates(cycle.startDate, activeWeek.weekNumber);

  function toggleDay(day: number) {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort(),
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || selectedDays.length === 0) return;
    setAdding(true);
    try {
      await onAddTactic(trimmed, selectedDays);
      setTitle("");
    } finally {
      setAdding(false);
    }
  }

  const visibleDays =
    mobileDayFilter === "all"
      ? [0, 1, 2, 3, 4, 5, 6]
      : [mobileDayFilter];

  return (
    <div className="space-y-5">
      {/* Week Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
              W{String(activeWeek.weekNumber).padStart(2, "0")} 今週ボード
            </span>
            <p className="mt-1.5 text-xs text-slate-500">
              {formatShortDate(weekDates[0])} 〜 {formatShortDate(weekDates[6])}
            </p>
          </div>
          {activeWeek.milestone && (
            <p className="text-xs font-medium text-slate-700 sm:text-sm">
              マイルストーン: {activeWeek.milestone}
            </p>
          )}
        </div>

        <div className="mt-4">
          <ScoreBar
            score={activeWeek.score}
            completed={activeWeek.completedTactics}
            total={activeWeek.totalTactics}
            compact
          />
        </div>
      </section>

      {/* Add Tactic Form */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-bold text-slate-900">
          今週の戦術を追加（単日・複数曜日・毎日）
        </h2>
        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例：金フレ100語 / MVPのログイン実装"
              className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
            <button
              type="submit"
              disabled={adding || !title.trim() || selectedDays.length === 0}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-95 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              <span>追加 ({selectedDays.length}日)</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {DAY_LABELS.map((label, idx) => {
              const active = selectedDays.includes(idx);
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => toggleDay(idx)}
                  className={`min-h-9 min-w-10 rounded-lg px-2.5 text-xs font-bold transition active:scale-95 ${
                    active
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {label}
                </button>
              );
            })}
            <span className="mx-1 text-slate-300">|</span>
            <button
              type="button"
              onClick={() => setSelectedDays([0, 1, 2, 3, 4, 5, 6])}
              className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
            >
              毎日
            </button>
            <button
              type="button"
              onClick={() => setSelectedDays([0, 1, 2, 3, 4])}
              className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
            >
              平日
            </button>
            <button
              type="button"
              onClick={() => setSelectedDays([todayDayOfWeek])}
              className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
            >
              今日のみ
            </button>
          </div>
        </form>
      </section>

      {/* Mobile Day Filter */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 md:hidden">
        <button
          type="button"
          onClick={() => setMobileDayFilter("all")}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
            mobileDayFilter === "all"
              ? "bg-slate-900 text-white"
              : "bg-white text-slate-600 ring-1 ring-slate-200"
          }`}
        >
          すべて
        </button>
        {DAY_LABELS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => setMobileDayFilter(idx)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
              mobileDayFilter === idx
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200"
            }`}
          >
            {label}
            {weekDates[idx] === today ? "・今日" : ""}
          </button>
        ))}
      </div>

      {/* 7-Day Grid (PC) / Filtered List (Mobile) */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {visibleDays.map((dayIdx) => {
          const dayTactics = tactics.filter((t) => t.dayOfWeek === dayIdx);
          const isToday = weekDates[dayIdx] === today;
          const dateLabel = formatShortDate(weekDates[dayIdx]);
          const doneCount = dayTactics.filter((t) => t.completed).length;

          return (
            <section
              key={dayIdx}
              className={`flex flex-col rounded-2xl border bg-white p-4 shadow-sm ${
                isToday
                  ? "border-indigo-400 ring-2 ring-indigo-500/15"
                  : "border-slate-200"
              }`}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-sm font-bold ${
                      isToday ? "text-indigo-700" : "text-slate-900"
                    }`}
                  >
                    {dateLabel}
                  </span>
                  {isToday && (
                    <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[11px] font-bold text-indigo-700">
                      TODAY
                    </span>
                  )}
                </div>
                <span className="text-xs font-medium text-slate-400">
                  {doneCount}/{dayTactics.length}
                </span>
              </div>

              {dayTactics.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  戦術なし
                </p>
              ) : (
                <ul className="space-y-2">
                  {dayTactics.map((tactic) => (
                    <li
                      key={tactic.id}
                      className="rounded-xl border border-slate-100 bg-slate-50/70 p-2"
                    >
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleTactic(tactic)}
                          className="flex min-h-9 flex-1 items-start gap-2 pt-0.5 text-left transition active:scale-[0.98]"
                        >
                          {tactic.completed ? (
                            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                          ) : (
                            <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
                          )}
                          <span
                            className={`text-sm leading-snug ${
                              tactic.completed
                                ? "text-slate-400 line-through"
                                : "text-slate-800"
                            }`}
                          >
                            {tactic.title}
                          </span>
                        </button>
                      </div>

                      <div className="mt-1.5 flex items-center justify-end gap-1.5 border-t border-slate-200/70 pt-1.5">
                        <select
                          aria-label="曜日変更"
                          value={tactic.dayOfWeek}
                          onChange={(e) =>
                            onMoveTacticDay(tactic.id, Number(e.target.value))
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 outline-none"
                        >
                          {DAY_LABELS.map((l, i) => (
                            <option key={l} value={i}>
                              {l}曜
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          title="削除"
                          onClick={() => onDeleteTactic(tactic.id)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 active:scale-90"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
