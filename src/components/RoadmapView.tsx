"use client";

import { useEffect, useState } from "react";
import { Flag, PlusCircle, Save } from "lucide-react";
import type { CycleDto, WeekSummaryDto } from "@/types/sprint";

interface RoadmapViewProps {
  cycle: CycleDto;
  weeks: WeekSummaryDto[];
  onUpdateCycle: (
    cycleId: number,
    payload: {
      goalTitle: string;
      goalLagTarget: string;
      goalLagCurrent: string;
    },
  ) => Promise<void>;
  onUpdateWeekMilestone: (weekId: number, milestone: string) => Promise<void>;
  onStartNewCycle: () => void;
}

export function RoadmapView({
  cycle,
  weeks,
  onUpdateCycle,
  onUpdateWeekMilestone,
  onStartNewCycle,
}: RoadmapViewProps) {
  const [goalTitle, setGoalTitle] = useState(cycle.goalTitle);
  const [goalLagTarget, setGoalLagTarget] = useState(cycle.goalLagTarget);
  const [goalLagCurrent, setGoalLagCurrent] = useState(cycle.goalLagCurrent);
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalSaved, setGoalSaved] = useState(false);

  const [milestones, setMilestones] = useState<Record<number, string>>({});
  const [savingWeekId, setSavingWeekId] = useState<number | null>(null);

  useEffect(() => {
    setGoalTitle(cycle.goalTitle);
    setGoalLagTarget(cycle.goalLagTarget);
    setGoalLagCurrent(cycle.goalLagCurrent);
  }, [cycle]);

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

  return (
    <div className="space-y-5">
      {/* Goal Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flag className="h-5 w-5 text-indigo-600" />
            <h1 className="text-lg font-bold text-slate-900">
              {cycle.title} — 12週ロードマップ
            </h1>
          </div>

          <button
            type="button"
            onClick={onStartNewCycle}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>新しい12週サイクル</span>
          </button>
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
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingGoal ? "保存中..." : "目標を保存"}</span>
            </button>
          </div>
        </form>
      </section>

      {/* W01..W12 Reverse Roadmap */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">
            W01〜W12 逆算マイルストーン
          </h2>
          <span className="text-xs text-slate-500">
            入力欄からフォーカスを外すと自動保存されます
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {[...weeks].reverse().map((week) => {
            const badge =
              week.status === "reviewed"
                ? { label: "完了", cls: "bg-emerald-50 text-emerald-700" }
                : week.status === "active"
                  ? { label: "進行中", cls: "bg-indigo-50 text-indigo-700" }
                  : { label: "予定", cls: "bg-slate-100 text-slate-500" };

            return (
              <div
                key={week.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-3"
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
                  {(week.status === "reviewed" || week.totalTactics > 0) && (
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
      </section>
    </div>
  );
}
