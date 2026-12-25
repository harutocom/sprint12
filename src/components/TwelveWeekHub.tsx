"use client";

import { useState } from "react";
import type {
  CycleDto,
  JournalDto,
  TacticDto,
  WeekSummaryDto,
} from "@/types/sprint";
import { RoadmapView } from "./RoadmapView";
import { WamView } from "./WamView";
import { WeekView } from "./WeekView";

type SubTab = "week" | "wam" | "roadmap";

interface TwelveWeekHubProps {
  cycle: CycleDto;
  activeWeek: WeekSummaryDto;
  weeks: WeekSummaryDto[];
  tactics: TacticDto[];
  allJournals: JournalDto[];
  today: string;
  todayDayOfWeek: number;
  initialSubTab?: SubTab;
  onToggleTactic: (tactic: TacticDto) => Promise<void>;
  onMoveTacticDay: (tacticId: number, newDay: number) => Promise<void>;
  onAddTactic: (title: string, daysOfWeek: number[]) => Promise<void>;
  onDeleteTactic: (tacticId: number) => Promise<void>;
  onSaveWeekReview: (weekId: number, reviewNote: string) => Promise<void>;
  onCompleteWeek: (
    weekId: number,
    options: {
      reviewNote: string;
      goalLagCurrent: string;
      carryOverTactics: boolean;
    },
  ) => Promise<void>;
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

const SUB_TABS: { key: SubTab; label: string }[] = [
  { key: "week", label: "今週" },
  { key: "wam", label: "WAM" },
  { key: "roadmap", label: "ロードマップ" },
];

export function TwelveWeekHub(props: TwelveWeekHubProps) {
  const [subTab, setSubTab] = useState<SubTab>(props.initialSubTab ?? "week");

  return (
    <div className="space-y-4">
      <div className="inline-flex w-full rounded-xl bg-slate-200/70 p-1 sm:w-auto">
        {SUB_TABS.map((item) => {
          const active = subTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setSubTab(item.key)}
              className={`flex-1 rounded-lg px-4 py-1.5 text-xs font-bold transition active:scale-95 sm:flex-initial ${
                active
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {subTab === "week" && (
        <WeekView
          cycle={props.cycle}
          activeWeek={props.activeWeek}
          tactics={props.tactics}
          today={props.today}
          todayDayOfWeek={props.todayDayOfWeek}
          onToggleTactic={props.onToggleTactic}
          onMoveTacticDay={props.onMoveTacticDay}
          onAddTactic={props.onAddTactic}
          onDeleteTactic={props.onDeleteTactic}
        />
      )}

      {subTab === "wam" && (
        <WamView
          cycle={props.cycle}
          activeWeek={props.activeWeek}
          weeks={props.weeks}
          allJournals={props.allJournals}
          onSaveWeekReview={props.onSaveWeekReview}
          onCompleteWeek={props.onCompleteWeek}
        />
      )}

      {subTab === "roadmap" && (
        <RoadmapView
          cycle={props.cycle}
          weeks={props.weeks}
          activeWeekNumber={props.activeWeek.weekNumber}
          onUpdateCycle={props.onUpdateCycle}
          onUpdateWeekMilestone={props.onUpdateWeekMilestone}
          onRestartCycle={props.onRestartCycle}
          onStartNewCycle={props.onStartNewCycle}
        />
      )}
    </div>
  );
}
