"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  Circle,
  History,
  PenLine,
  Plus,
  Save,
  Target,
} from "lucide-react";
import { DAY_LABELS, formatShortDate } from "@/lib/dates";
import type {
  CycleDto,
  JournalDto,
  TacticDto,
  WeekSummaryDto,
} from "@/types/sprint";
import { ScoreBar } from "./ScoreBar";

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
  onToggleTactic: (tactic: TacticDto) => Promise<void>;
  onMoveTacticDay: (tacticId: number, newDay: number) => Promise<void>;
  onMoveTacticsToToday: (tacticIds: number[]) => Promise<void>;
  onAddTactic: (title: string, daysOfWeek: number[]) => Promise<void>;
  onSaveJournal: (date: string, content: string) => Promise<void>;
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
  onToggleTactic,
  onMoveTacticDay,
  onMoveTacticsToToday,
  onAddTactic,
  onSaveJournal,
}: TodayViewProps) {
  const [newTitle, setNewTitle] = useState("");
  const [adding, setAdding] = useState(false);
  const [movingId, setMovingId] = useState<number | null>(null);

  const [journalText, setJournalText] = useState(todayJournal?.content ?? "");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">(
    "idle",
  );

  // Yesterday recovery state
  const skipKey = `sprint12:yesterday-skip:${cycle.id}:${today}`;
  const [yesterdaySkipped, setYesterdaySkipped] = useState(false);
  const [editingYesterday, setEditingYesterday] = useState(false);
  const [yesterdayDraft, setYesterdayDraft] = useState("");
  const [savingYesterday, setSavingYesterday] = useState(false);
  const [movingYesterday, setMovingYesterday] = useState(false);

  useEffect(() => {
    try {
      setYesterdaySkipped(window.localStorage.getItem(skipKey) === "1");
    } catch {
      setYesterdaySkipped(false);
    }
  }, [skipKey]);

  useEffect(() => {
    setJournalText(todayJournal?.content ?? "");
    setSaveStatus("idle");
  }, [todayJournal?.id, todayJournal?.content, today]);

  const todayTactics = tactics.filter((t) => t.dayOfWeek === todayDayOfWeek);
  const remainingDays = 7 - todayDayOfWeek; // including today

  const missingYesterdayJournal =
    !yesterdayJournal || yesterdayJournal.content.trim().length === 0;
  const yesterdayIncompleteTactics =
    todayDayOfWeek > 0
      ? tactics.filter(
          (t) => t.dayOfWeek === todayDayOfWeek - 1 && !t.completed,
        )
      : [];
  const showYesterdayBanner =
    today > cycle.startDate &&
    !yesterdaySkipped &&
    (missingYesterdayJournal || yesterdayIncompleteTactics.length > 0);

  function handleSkipYesterday() {
    setYesterdaySkipped(true);
    setEditingYesterday(false);
    try {
      window.localStorage.setItem(skipKey, "1");
    } catch {
      // ignore storage quota errors
    }
  }

  async function handleSaveYesterdayJournal() {
    if (!yesterdayDraft.trim()) return;
    setSavingYesterday(true);
    try {
      await onSaveJournal(yesterday, yesterdayDraft);
      setEditingYesterday(false);
      setYesterdayDraft("");
    } finally {
      setSavingYesterday(false);
    }
  }

  async function handleMoveYesterdayToToday() {
    const ids = yesterdayIncompleteTactics.map((t) => t.id);
    if (ids.length === 0) return;
    setMovingYesterday(true);
    try {
      await onMoveTacticsToToday(ids);
    } finally {
      setMovingYesterday(false);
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

  return (
    <div className="space-y-5">
      {/* Header Summary Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
              W{String(activeWeek.weekNumber).padStart(2, "0")} / 12
            </span>
            <span className="text-xs font-semibold text-indigo-700 tabular-nums">
              {cycleDayNumber < 1
                ? `開始まであと${1 - cycleDayNumber}日`
                : `Day ${Math.min(84, cycleDayNumber)} / 84`}
            </span>
            <span className="text-xs font-medium text-slate-500">
              {formatShortDate(today)} ・ 今週あと{remainingDays}日
            </span>
          </div>
          <span className="text-xs font-medium text-slate-500">
            {cycle.title}
          </span>
        </div>

        <div className="mt-3 flex items-start gap-2">
          <Target className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 sm:text-base">
              {cycle.goalTitle}
            </p>
            {activeWeek.milestone && (
              <p className="mt-0.5 text-xs text-slate-600">
                今週のマイルストーン: {activeWeek.milestone}
              </p>
            )}
          </div>
        </div>

        <div className="mt-4">
          <ScoreBar
            score={activeWeek.score}
            completed={activeWeek.completedTactics}
            total={activeWeek.totalTactics}
          />
        </div>
      </section>

      {/* Yesterday Recovery Banner */}
      {showYesterdayBanner && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-900">
              <History className="h-4 w-4 shrink-0 text-amber-700" />
              <p className="text-sm font-bold">
                昨日（{formatShortDate(yesterday)}）の記録がまだです
              </p>
            </div>
            <button
              type="button"
              onClick={handleSkipYesterday}
              className="text-xs font-semibold text-amber-800/80 underline-offset-2 hover:text-amber-950 hover:underline"
            >
              昨日はスキップ
            </button>
          </div>

          <p className="mt-1 text-xs text-amber-800/90">
            {missingYesterdayJournal && yesterdayIncompleteTactics.length > 0
              ? `ジャーナル未記入・未完了の戦術 ${yesterdayIncompleteTactics.length} 件があります。気づいたときに1行だけでも拾っておけます。`
              : missingYesterdayJournal
                ? "ジャーナルが空欄です。1行だけでも残せます（気にせずスキップしてもOK）。"
                : `昨日の未完了戦術が ${yesterdayIncompleteTactics.length} 件残っています。`}
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            {missingYesterdayJournal && !editingYesterday && (
              <button
                type="button"
                onClick={() => setEditingYesterday(true)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 ring-1 ring-amber-300 transition hover:bg-amber-100/60 active:scale-95"
              >
                <PenLine className="h-3.5 w-3.5" />
                <span>昨日を1行書く</span>
              </button>
            )}

            {yesterdayIncompleteTactics.length > 0 && (
              <button
                type="button"
                disabled={movingYesterday}
                onClick={handleMoveYesterdayToToday}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700 active:scale-95 disabled:opacity-50"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span>
                  {movingYesterday
                    ? "移動中..."
                    : `未完了を今日へ移す（${yesterdayIncompleteTactics.length}件）`}
                </span>
              </button>
            )}
          </div>

          {editingYesterday && (
            <div className="mt-3 space-y-2 border-t border-amber-200/80 pt-3">
              <textarea
                value={yesterdayDraft}
                onChange={(e) => setYesterdayDraft(e.target.value)}
                rows={3}
                placeholder={`昨日（${formatShortDate(yesterday)}）のできたこと・詰まったことを1行で...`}
                className="w-full rounded-xl border border-amber-300 bg-white p-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingYesterday(false);
                    setYesterdayDraft("");
                  }}
                  className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-amber-100/70"
                >
                  キャンセル
                </button>
                <button
                  type="button"
                  disabled={savingYesterday || !yesterdayDraft.trim()}
                  onClick={handleSaveYesterdayJournal}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{savingYesterday ? "保存中..." : "昨日分を保存"}</span>
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Main 2-Column Area (PC) / Stacked (Mobile) */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Today's Tactics */}
        <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              今日の戦術（{DAY_LABELS[todayDayOfWeek]}曜）
            </h2>
            <span className="text-xs font-medium text-slate-500">
              {todayTactics.filter((t) => t.completed).length}/
              {todayTactics.length}
            </span>
          </div>

          {todayTactics.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-sm text-slate-500">
              今日に割り当てられた戦術はまだありません。
              <br />
              下のフォーム、または「今週」タブから追加できます。
            </div>
          ) : (
            <ul className="space-y-2">
              {todayTactics.map((tactic) => {
                const isMoving = movingId === tactic.id;
                return (
                  <li
                    key={tactic.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 transition hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-2 p-2.5 sm:p-3">
                      <button
                        type="button"
                        onClick={() => onToggleTactic(tactic)}
                        className="flex min-h-11 flex-1 items-center gap-3 text-left transition active:scale-[0.98]"
                      >
                        {tactic.completed ? (
                          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
                        ) : (
                          <Circle className="h-6 w-6 shrink-0 text-slate-400" />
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
                        className={`inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg px-2 text-xs font-medium transition active:scale-95 ${
                          isMoving
                            ? "bg-indigo-100 text-indigo-700"
                            : "text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                        }`}
                      >
                        <ArrowRightLeft className="h-4 w-4" />
                      </button>
                    </div>

                    {isMoving && (
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200 px-3 py-2">
                        <span className="mr-1 text-xs text-slate-500">
                          移動先:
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
                            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                              idx === tactic.dayOfWeek
                                ? "bg-slate-200 text-slate-400"
                                : "bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-indigo-50 hover:text-indigo-700"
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

          {/* Quick Add for Today */}
          <form onSubmit={handleAdd} className="mt-4 flex gap-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="今日の戦術を追加..."
              className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
            <button
              type="submit"
              disabled={adding || !newTitle.trim()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-95 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              <span>追加</span>
            </button>
          </form>
        </section>

        {/* Today's Journal */}
        <section className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              今日のジャーナル
            </h2>
            <span className="text-xs font-medium text-slate-500">
              {saveStatus === "saving"
                ? "保存中..."
                : saveStatus === "saved"
                  ? "保存済み"
                  : todayJournal?.content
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
            rows={8}
            placeholder="今日やること、気づき、できたこと、詰まったことなどを自由に記録..."
            className="w-full flex-1 resize-y rounded-xl border border-slate-300 bg-slate-50/40 p-3.5 text-sm leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
          />

          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-xs text-slate-400">
              ※ 週次レビュー（WAM）で今週分をまとめて見返せます
            </p>
            <button
              type="button"
              onClick={handleSaveJournal}
              disabled={saveStatus === "saving"}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white transition hover:bg-indigo-700 active:scale-95 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>保存</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
