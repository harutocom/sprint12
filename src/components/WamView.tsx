"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Award, BookOpen, CheckSquare } from "lucide-react";
import { formatShortDate, getWeekDates } from "@/lib/dates";
import type { CycleDto, JournalDto, WeekSummaryDto } from "@/types/sprint";
import { ScoreBar } from "./ScoreBar";

interface WamViewProps {
  cycle: CycleDto;
  activeWeek: WeekSummaryDto;
  weeks: WeekSummaryDto[];
  weekJournals: JournalDto[];
  onSaveWeekReview: (weekId: number, reviewNote: string) => Promise<void>;
  onCompleteWeek: (
    weekId: number,
    options: {
      reviewNote: string;
      goalLagCurrent: string;
      carryOverTactics: boolean;
    },
  ) => Promise<void>;
}

export function WamView({
  cycle,
  activeWeek,
  weeks,
  weekJournals,
  onSaveWeekReview,
  onCompleteWeek,
}: WamViewProps) {
  const [reviewNote, setReviewNote] = useState(activeWeek.reviewNote);
  const [goalLagCurrent, setGoalLagCurrent] = useState(cycle.goalLagCurrent);
  const [carryOverTactics, setCarryOverTactics] = useState(true);
  const [savingNote, setSavingNote] = useState(false);
  const [completing, setCompleting] = useState(false);

  useEffect(() => {
    setReviewNote(activeWeek.reviewNote);
  }, [activeWeek.id, activeWeek.reviewNote]);

  useEffect(() => {
    setGoalLagCurrent(cycle.goalLagCurrent);
  }, [cycle.id, cycle.goalLagCurrent]);

  const weekDates = getWeekDates(cycle.startDate, activeWeek.weekNumber);
  const journalMap = new Map(weekJournals.map((j) => [j.date, j]));
  const nextWeek = weeks.find(
    (w) => w.weekNumber === activeWeek.weekNumber + 1,
  );
  const isCycleCompleted =
    activeWeek.weekNumber === 12 && activeWeek.status === "reviewed";

  async function handleComplete() {
    setCompleting(true);
    try {
      await onCompleteWeek(activeWeek.id, {
        reviewNote,
        goalLagCurrent,
        carryOverTactics,
      });
    } finally {
      setCompleting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* 1. Score Diagnosis */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-indigo-600" />
          <h1 className="text-lg font-bold text-slate-900">
            W{String(activeWeek.weekNumber).padStart(2, "0")} 週次レビュー（WAM）
          </h1>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {formatShortDate(weekDates[0])} 〜 {formatShortDate(weekDates[6])}
        </p>

        <div className="mt-4">
          <ScoreBar
            score={activeWeek.score}
            completed={activeWeek.completedTactics}
            total={activeWeek.totalTactics}
          />
        </div>

        <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
          {activeWeek.totalTactics === 0 ? (
            <span>今週はまだ戦術が登録されていません。</span>
          ) : activeWeek.score >= 85 ? (
            <span className="font-medium text-emerald-700">
              実行スコア 85%以上を達成。実行面は順調です（もし目標の現在地が動いていなければ、来週の戦術内容＝戦略を調整します）。
            </span>
          ) : (
            <span className="font-medium text-amber-700">
              85%未満です。意志を責めず、「戦術を詰め込みすぎていないか／曜日配置に無理がないか」を確認して来週の負荷を調整しましょう。
            </span>
          )}
        </div>
      </section>

      {/* 2. Weekly Journals + Review Form */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* This Week's Journals */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-slate-600" />
            <h2 className="text-base font-bold text-slate-900">
              今週のジャーナル（最大7日分）
            </h2>
          </div>

          <div className="space-y-2.5">
            {weekDates.map((dateStr) => {
              const entry = journalMap.get(dateStr);
              const hasContent = Boolean(entry && entry.content.trim().length > 0);
              return (
                <div
                  key={dateStr}
                  className={`rounded-xl border p-3 ${
                    hasContent
                      ? "border-slate-200 bg-slate-50/70"
                      : "border-slate-100 bg-white"
                  }`}
                >
                  <p className="text-xs font-bold text-slate-700">
                    {formatShortDate(dateStr)}
                  </p>
                  {hasContent ? (
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                      {entry!.content}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-xs text-slate-400">記録なし</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Review & Next Week Transition */}
        <section className="flex flex-col space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              振り返りと現在地の更新
            </h2>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              今週の振り返りメモ
            </label>
            <textarea
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              rows={5}
              placeholder="今週うまくいったこと、詰まった理由、来週変えること..."
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50/40 p-3 text-sm leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
            />
            <div className="mt-1.5 flex justify-end">
              <button
                type="button"
                disabled={savingNote}
                onClick={async () => {
                  setSavingNote(true);
                  try {
                    await onSaveWeekReview(activeWeek.id, reviewNote);
                  } finally {
                    setSavingNote(false);
                  }
                }}
                className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
              >
                {savingNote ? "保存中..." : "メモだけ保存"}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              目標の現在地（Lag実績）
            </label>
            {cycle.goalLagTarget && (
              <p className="mt-0.5 text-xs text-slate-500">
                目標ライン: {cycle.goalLagTarget}
              </p>
            )}
            <input
              type="text"
              value={goalLagCurrent}
              onChange={(e) => setGoalLagCurrent(e.target.value)}
              placeholder="例：金フレ400語完了、模試540点"
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {nextWeek ? (
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5">
              <p className="text-xs font-bold text-indigo-900">
                来週（W{String(nextWeek.weekNumber).padStart(2, "0")}）の逆算マイルストーン
              </p>
              <p className="mt-1 text-sm text-indigo-800">
                {nextWeek.milestone || "未設定（「12週」タブで編集できます）"}
              </p>

              <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={carryOverTactics}
                  onChange={(e) => setCarryOverTactics(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                <span>今週の戦術を来週にも引き継ぐ（未完了状態でコピー）</span>
              </label>
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800">
              W12（最終週）のレビューです。確定するとこの12週間サイクルが完了になります。
            </div>
          )}

          {!isCycleCompleted ? (
            <button
              type="button"
              disabled={completing}
              onClick={handleComplete}
              className="mt-auto inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
            >
              {nextWeek ? (
                <>
                  <span>
                    W{String(activeWeek.weekNumber).padStart(2, "0")}
                    を締めて W{String(nextWeek.weekNumber).padStart(2, "0")}
                    へ進む
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </>
              ) : (
                <>
                  <CheckSquare className="h-4 w-4" />
                  <span>W12を締めてサイクルを完了する</span>
                </>
              )}
            </button>
          ) : (
            <p className="text-center text-sm font-bold text-emerald-700">
              この12週間サイクルは完了しました！
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
