"use client";

import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Flag,
  Loader2,
  PlusCircle,
  RotateCcw,
  Save,
} from "lucide-react";
import type { CycleDto, WeekSummaryDto } from "@/types/sprint";

type MonthKey = "month1Milestone" | "month2Milestone" | "month3Milestone";

const MONTH_PHASES: {
  month: 1 | 2 | 3;
  label: string;
  rangeLabel: string;
  weekStart: number;
  weekEnd: number;
  field: MonthKey;
}[] = [
  {
    month: 1,
    label: "Month 1",
    rangeLabel: "W01〜W04",
    weekStart: 1,
    weekEnd: 4,
    field: "month1Milestone",
  },
  {
    month: 2,
    label: "Month 2",
    rangeLabel: "W05〜W08",
    weekStart: 5,
    weekEnd: 8,
    field: "month2Milestone",
  },
  {
    month: 3,
    label: "Month 3",
    rangeLabel: "W09〜W12",
    weekStart: 9,
    weekEnd: 12,
    field: "month3Milestone",
  },
];

interface RoadmapViewProps {
  cycle: CycleDto;
  weeks: WeekSummaryDto[];
  activeWeekNumber: number;
  onUpdateCycle: (
    cycleId: number,
    payload: Partial<{
      goalTitle: string;
      goalLagTarget: string;
      goalLagCurrent: string;
      month1Milestone: string;
      month2Milestone: string;
      month3Milestone: string;
    }>,
  ) => Promise<void>;
  onUpdateWeekMilestone: (weekId: number, milestone: string) => Promise<void>;
  onRestartCycle: (cycleId: number) => Promise<void>;
  onStartNewCycle: () => void;
}

export function RoadmapView({
  cycle,
  weeks,
  activeWeekNumber,
  onUpdateCycle,
  onUpdateWeekMilestone,
  onRestartCycle,
  onStartNewCycle,
}: RoadmapViewProps) {
  const currentMonth = Math.min(3, Math.max(1, Math.ceil(activeWeekNumber / 4)));

  const [goalTitle, setGoalTitle] = useState(cycle.goalTitle);
  const [goalLagTarget, setGoalLagTarget] = useState(cycle.goalLagTarget);
  const [goalLagCurrent, setGoalLagCurrent] = useState(cycle.goalLagCurrent);
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalSaved, setGoalSaved] = useState(false);

  const [monthDrafts, setMonthDrafts] = useState<Record<MonthKey, string>>({
    month1Milestone: cycle.month1Milestone,
    month2Milestone: cycle.month2Milestone,
    month3Milestone: cycle.month3Milestone,
  });
  const [savingMonth, setSavingMonth] = useState<MonthKey | null>(null);

  const [expandedMonths, setExpandedMonths] = useState<Record<number, boolean>>({
    1: currentMonth === 1,
    2: currentMonth === 2,
    3: currentMonth === 3,
  });

  const [milestones, setMilestones] = useState<Record<number, string>>({});
  const [savingWeekId, setSavingWeekId] = useState<number | null>(null);
  const [restarting, setRestarting] = useState(false);

  useEffect(() => {
    setGoalTitle(cycle.goalTitle);
    setGoalLagTarget(cycle.goalLagTarget);
    setGoalLagCurrent(cycle.goalLagCurrent);
    setMonthDrafts({
      month1Milestone: cycle.month1Milestone,
      month2Milestone: cycle.month2Milestone,
      month3Milestone: cycle.month3Milestone,
    });
  }, [cycle]);

  useEffect(() => {
    setExpandedMonths({
      1: currentMonth === 1,
      2: currentMonth === 2,
      3: currentMonth === 3,
    });
  }, [currentMonth]);

  useEffect(() => {
    const map: Record<number, string> = {};
    for (const w of weeks) {
      map[w.id] = w.milestone;
    }
    setMilestones(map);
  }, [weeks]);

  async function handleSaveGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    setSavingGoal(true);
    setGoalSaved(false);
    try {
      await onUpdateCycle(cycle.id, {
        goalTitle,
        goalLagTarget,
        goalLagCurrent,
      });
      setGoalSaved(true);
    } finally {
      setSavingGoal(false);
    }
  }

  async function handleMonthBlur(field: MonthKey) {
    const draft = monthDrafts[field].trim();
    const original = cycle[field].trim();
    if (draft === original) return;
    setSavingMonth(field);
    try {
      await onUpdateCycle(cycle.id, { [field]: draft });
    } finally {
      setSavingMonth(null);
    }
  }

  async function handleMilestoneBlur(week: WeekSummaryDto) {
    const draft = (milestones[week.id] ?? "").trim();
    if (draft === week.milestone.trim()) return;
    setSavingWeekId(week.id);
    try {
      await onUpdateWeekMilestone(week.id, draft);
    } finally {
      setSavingWeekId(null);
    }
  }

  function toggleMonth(month: number) {
    setExpandedMonths((prev) => ({
      ...prev,
      [month]: !prev[month],
    }));
  }

  return (
    <div className="space-y-5">
      {/* 1. 12-Week Goal Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flag className="h-5 w-5 text-indigo-600" />
            <h1 className="text-lg font-bold text-slate-900">
              {cycle.title} — 12週ロードマップ
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={restarting}
              onClick={async () => {
                const ok = window.confirm(
                  "今日を W01・Day 1 として仕切り直しますか？\n（目標・1ヶ月マイルストーン・各週マイルストーン・既存ジャーナルは保持されます）",
                );
                if (!ok) return;
                setRestarting(true);
                try {
                  await onRestartCycle(cycle.id);
                } finally {
                  setRestarting(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 active:scale-95 disabled:opacity-60"
            >
              {restarting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              <span>
                {restarting ? "リセット中..." : "今日を1日目にして仕切り直す"}
              </span>
            </button>

            <button
              type="button"
              onClick={onStartNewCycle}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>新しい12週サイクル</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveGoal} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              12週目標（1つ）
            </label>
            <input
              type="text"
              value={goalTitle}
              onChange={(e) => {
                setGoalTitle(e.target.value);
                setGoalSaved(false);
              }}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                12週後の達成基準（Lag目標）
              </label>
              <input
                type="text"
                value={goalLagTarget}
                onChange={(e) => {
                  setGoalLagTarget(e.target.value);
                  setGoalSaved(false);
                }}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                現在地（Lag実績）
              </label>
              <input
                type="text"
                value={goalLagCurrent}
                onChange={(e) => {
                  setGoalLagCurrent(e.target.value);
                  setGoalSaved(false);
                }}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3">
            {goalSaved && (
              <span className="text-xs font-medium text-emerald-600">
                目標を更新しました
              </span>
            )}
            <button
              type="submit"
              disabled={savingGoal || !goalTitle.trim()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-95 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingGoal ? "保存中..." : "目標を保存"}</span>
            </button>
          </div>
        </form>
      </section>

      {/* 2. 3-Month Phase Cards */}
      <div className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-slate-800">
            1ヶ月マイルストーン × 今月の4週間
          </h2>
          <span className="text-xs text-slate-500">
            入力欄からフォーカスを外すと自動保存されます
          </span>
        </div>

        {MONTH_PHASES.map((phase) => {
          const isCurrent = phase.month === currentMonth;
          const isExpanded = Boolean(expandedMonths[phase.month]);
          const phaseWeeks = weeks.filter(
            (w) =>
              w.weekNumber >= phase.weekStart && w.weekNumber <= phase.weekEnd,
          );

          return (
            <section
              key={phase.month}
              className={`rounded-2xl border bg-white p-5 shadow-sm transition ${
                isCurrent
                  ? "border-indigo-300 ring-2 ring-indigo-500/10"
                  : "border-slate-200"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                      isCurrent
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {phase.label}（{phase.rangeLabel}）
                  </span>
                  {isCurrent && (
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700">
                      現在フェーズ
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => toggleMonth(phase.month)}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  {isExpanded ? (
                    <>
                      <ChevronDown className="h-4 w-4" />
                      <span>4週間を閉じる</span>
                    </>
                  ) : (
                    <>
                      <ChevronRight className="h-4 w-4" />
                      <span>4週間を開く</span>
                    </>
                  )}
                </button>
              </div>

              {/* 1-Month Milestone Input */}
              <div className="mt-3">
                <label className="block text-[11px] font-semibold text-slate-500">
                  {phase.label} のマイルストーン
                </label>
                <div className="relative mt-1">
                  <input
                    type="text"
                    value={monthDrafts[phase.field]}
                    onChange={(e) =>
                      setMonthDrafts((prev) => ({
                        ...prev,
                        [phase.field]: e.target.value,
                      }))
                    }
                    onBlur={() => handleMonthBlur(phase.field)}
                    placeholder={`${phase.label} 終了時点の到達状態（1行）`}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                  {savingMonth === phase.field && (
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                      保存中...
                    </span>
                  )}
                </div>
              </div>

              {/* Expanded 4 Weeks */}
              {isExpanded && (
                <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100 pt-2">
                  {phaseWeeks.map((week) => {
                    const badge =
                      week.status === "reviewed"
                        ? { label: "完了", cls: "bg-emerald-50 text-emerald-700" }
                        : week.status === "active"
                          ? { label: "進行中", cls: "bg-indigo-50 text-indigo-700" }
                          : week.status === "missed"
                            ? {
                                label: "未レビュー",
                                cls: "bg-amber-50 text-amber-700",
                              }
                            : { label: "予定", cls: "bg-slate-100 text-slate-500" };

                    return (
                      <div
                        key={week.id}
                        className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:gap-3"
                      >
                        <div className="flex shrink-0 items-center gap-2 sm:w-36">
                          <span className="w-10 text-sm font-bold text-slate-900 tabular-nums">
                            W{String(week.weekNumber).padStart(2, "0")}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                          {(week.status === "reviewed" ||
                            week.totalTactics > 0) && (
                            <span className="text-xs font-semibold text-slate-600 tabular-nums">
                              {week.score}%
                            </span>
                          )}
                        </div>

                        <div className="relative flex-1">
                          <input
                            type="text"
                            value={milestones[week.id] ?? ""}
                            onChange={(e) =>
                              setMilestones((prev) => ({
                                ...prev,
                                [week.id]: e.target.value,
                              }))
                            }
                            onBlur={() => handleMilestoneBlur(week)}
                            placeholder={`W${String(week.weekNumber).padStart(2, "0")} の到達マイルストーン（1行）`}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
                          />
                          {savingWeekId === week.id && (
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                              保存中...
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
