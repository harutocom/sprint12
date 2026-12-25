"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Award, BookOpen, CheckSquare, Loader2 } from "lucide-react";
import { formatShortDate, getWeekDates } from "@/lib/dates";
import type { CycleDto, JournalDto, WeekSummaryDto } from "@/types/sprint";
import { ScoreBar } from "./ScoreBar";

interface WamViewProps {
  cycle: CycleDto;
  activeWeek: WeekSummaryDto;
  weeks: WeekSummaryDto[];
  allJournals: JournalDto[];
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
  allJournals,
  onSaveWeekReview,
  onCompleteWeek,
}: WamViewProps) {
  const missedWeeks = weeks.filter((w) => w.status === "missed");
  const selectableWeeks = [...missedWeeks, activeWeek];

  const [selectedWeekId, setSelectedWeekId] = useState<number>(activeWeek.id);

  useEffect(() => {
    setSelectedWeekId((prev) =>
      selectableWeeks.some((w) => w.id === prev) ? prev : activeWeek.id,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWeek.id, missedWeeks.length]);

  const targetWeek =
    selectableWeeks.find((w) => w.id === selectedWeekId) ?? activeWeek;
  const isMissedPastWeek = targetWeek.status === "missed";

  const [reviewNote, setReviewNote] = useState(targetWeek.reviewNote);
  const [goalLagCurrent, setGoalLagCurrent] = useState(cycle.goalLagCurrent);
  const [carryOverTactics, setCarryOverTactics] = useState(!isMissedPastWeek);
  const [savingNote, setSavingNote] = useState(false);
  const [completing, setCompleting] = useState(false);

  useEffect(() => {
    setReviewNote(targetWeek.reviewNote);
    setCarryOverTactics(targetWeek.status !== "missed");
  }, [targetWeek.id, targetWeek.reviewNote, targetWeek.status]);

  useEffect(() => {
    setGoalLagCurrent(cycle.goalLagCurrent);
  }, [cycle.id, cycle.goalLagCurrent]);

  const weekDates = getWeekDates(cycle.startDate, targetWeek.weekNumber);
  const journalMap = new Map(allJournals.map((j) => [j.date, j]));
  const nextWeek = weeks.find(
    (w) => w.weekNumber === targetWeek.weekNumber + 1,
  );
  const isCycleCompleted =
    targetWeek.weekNumber === 12 && targetWeek.status === "reviewed";

  async function handleComplete() {
    setCompleting(true);
    try {
      await onCompleteWeek(targetWeek.id, {
        reviewNote,
        goalLagCurrent,
        carryOverTactics,
      });
      setSelectedWeekId(activeWeek.id);
    } finally {
      setCompleting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Missed Past Weeks Switcher */}
      {missedWeeks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3">
          <span className="text-xs font-semibold text-amber-800">
            未レビューの過去週があります：
          </span>
          {selectableWeeks.map((w) => {
            const selected = w.id === targetWeek.id;
            const isCurrent = w.id === activeWeek.id;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => setSelectedWeekId(w.id)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                  selected
                    ? "bg-slate-900 text-white"
                    : "bg-white text-slate-700 ring-1 ring-amber-300 hover:bg-amber-100"
                }`}
              >
                W{String(w.weekNumber).padStart(2, "0")}
                {isCurrent ? "（今週）" : "（未レビュー）"}
              </button>
            );
          })}
        </div>
      )}

      {/* 1. Score Diagnosis */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Award className="h-5 w-5 text-indigo-600" />
          <h1 className="text-lg font-bold text-slate-900">
            W{String(targetWeek.weekNumber).padStart(2, "0")} 週次レビュー（WAM）
          </h1>
          {isMissedPastWeek && (
            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
              過去週の振り返り
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {formatShortDate(weekDates[0])} 〜 {formatShortDate(weekDates[6])}
        </p>

        <div className="mt-4">
          <ScoreBar
            score={targetWeek.score}
            completed={targetWeek.completedTactics}
            total={targetWeek.totalTactics}
          />
        </div>

        <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
          {targetWeek.totalTactics === 0 ? (
            <span>この週はまだ戦術が登録されていません。</span>
          ) : targetWeek.score >= 85 ? (
            <span className="font-medium text-emerald-700">
              実行スコア 85%以上を達成。実行面は順調です（もし目標の現在地が動いていなければ、来週の戦術内容＝戦略を調整します）。
            </span>
          ) : (
            <span className="font-medium text-amber-700">
              85%未満です。意志を責めず、「戦術を詰め込みすぎていないか／曜日配置に無理がないか」を確認して負荷を調整しましょう。
            </span>
          )}
        </div>
      </section>

      {/* 2. Weekly Journals + Review Form */}
      <div className="grid gap-5 md:grid-cols-2">
        {/* Selected Week's Journals */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-slate-600" />
            <h2 className="text-base font-bold text-slate-900">
              W{String(targetWeek.weekNumber).padStart(2, "0")} のジャーナル（最大7日分）
            </h2>
          </div>

          <div className="space-y-2.5">
            {weekDates.map((dateStr) => {
              const entry = journalMap.get(dateStr);
              const hasContent = Boolean(
                entry && entry.content.trim().length > 0,
              );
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

        {/* Review & Complete */}
        <section className="flex flex-col space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              振り返りと現在地の更新
            </h2>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              W{String(targetWeek.weekNumber).padStart(2, "0")} の振り返りメモ
            </label>
            <textarea
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              rows={5}
              placeholder="うまくいったこと、詰まった理由、次週変えること..."
              className="mt-1 w-full rounded-xl border border-slate-300 bg-slate-50/40 p-3 text-sm leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
            />
            <div className="mt-1.5 flex justify-end">
              <button
                type="button"
                disabled={savingNote}
                onClick={async () => {
                  setSavingNote(true);
                  try {
                    await onSaveWeekReview(targetWeek.id, reviewNote);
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
                次週（W{String(nextWeek.weekNumber).padStart(2, "0")}）の逆算マイルストーン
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
                <span>この週の戦術を次週にも引き継ぐ（未完了状態でコピー）</span>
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
              className="mt-auto inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60"
            >
              {completing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>処理中...</span>
                </>
              ) : isMissedPastWeek ? (
                <>
                  <CheckSquare className="h-4 w-4" />
                  <span>
                    W{String(targetWeek.weekNumber).padStart(2, "0")}
                    のレビューを確定する
                  </span>
                </>
              ) : nextWeek ? (
                <>
                  <span>
                    W{String(targetWeek.weekNumber).padStart(2, "0")}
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
