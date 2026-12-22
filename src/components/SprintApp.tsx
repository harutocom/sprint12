"use client";

import { useState } from "react";
import {
  AlertCircle,
  Bell,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Map as MapIcon,
  RotateCcw,
} from "lucide-react";
import { useSprintState } from "@/hooks/useSprintState";
import { CycleSetupWizard, DatabaseSetupGuide } from "./CycleSetup";
import { LoadingSkeleton } from "./LoadingSkeleton";
import { NotificationModal } from "./NotificationModal";
import { RoadmapView } from "./RoadmapView";
import { TodayView } from "./TodayView";
import { WamView } from "./WamView";
import { WeekView } from "./WeekView";

type TabKey = "today" | "week" | "wam" | "roadmap";

const NAV_ITEMS: {
  key: TabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: "today", label: "今日", icon: CheckCircle2 },
  { key: "week", label: "今週", icon: CalendarDays },
  { key: "wam", label: "WAM", icon: ClipboardCheck },
  { key: "roadmap", label: "12週", icon: MapIcon },
];

export function SprintApp() {
  const [tab, setTab] = useState<TabKey>("today");
  const [creatingNewCycle, setCreatingNewCycle] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const {
    state,
    dbConfigured,
    loading,
    setLoading,
    syncing,
    error,
    undoTactic,
    errorToast,
    fetchState,
    handleToggleTactic,
    handleMoveTacticDay,
    handleMoveTacticsToToday,
    handleAddTactic,
    handleDeleteTactic,
    handleUndoDelete,
    handleSaveJournal,
    handleSaveWeekReview,
    handleCompleteWeek,
    handleUpdateCycle,
    handleUpdateWeekMilestone,
    handleRestartCycle,
  } = useSprintState();

  if (loading) {
    return <LoadingSkeleton />;
  }

  if (!dbConfigured) {
    return (
      <DatabaseSetupGuide
        onRetry={() => {
          setLoading(true);
          void fetchState();
        }}
      />
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center">
        <p className="text-sm font-semibold text-rose-600">{error}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void fetchState();
          }}
          className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition active:scale-95"
        >
          再読み込み
        </button>
      </div>
    );
  }

  if (!state?.cycle || !state.activeWeek || creatingNewCycle) {
    return (
      <div>
        {creatingNewCycle && state?.cycle && (
          <div className="mx-auto max-w-xl px-4 pt-6">
            <button
              type="button"
              onClick={() => setCreatingNewCycle(false)}
              className="text-xs font-semibold text-slate-600 transition hover:text-slate-900 active:scale-95"
            >
              ← 現在のサイクルに戻る
            </button>
          </div>
        )}
        <CycleSetupWizard
          onCreated={async () => {
            setCreatingNewCycle(false);
            await fetchState();
            setTab("roadmap");
          }}
        />
      </div>
    );
  }

  const weekLabel = `W${String(state.activeWeek.weekNumber).padStart(2, "0")}`;

  return (
    <div className="min-h-dvh md:flex">
      {/* PC Left Sidebar */}
      <aside className="hidden w-56 shrink-0 flex-col border-r border-slate-200 bg-white px-4 py-6 md:flex">
        <div className="mb-8 flex items-center gap-2.5 px-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
            12
          </div>
          <div>
            <p className="text-sm font-bold leading-none text-slate-900">
              Sprint12
            </p>
            <p className="mt-1 text-[11px] font-medium text-slate-400">
              {weekLabel} / 12
            </p>
          </div>
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition active:scale-[0.98] ${
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto space-y-2">
          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.98]"
          >
            <Bell className="h-4 w-4 text-slate-500" />
            <span>通知設定</span>
          </button>

          <div className="rounded-xl bg-slate-50 p-3">
            <div className="flex items-center justify-between gap-1.5 text-[11px] font-semibold text-slate-500">
              <span className="flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5" />
                <span>今週のスコア</span>
              </span>
              {syncing && (
                <span
                  title="同期中"
                  className="h-2 w-2 animate-pulse rounded-full bg-indigo-500"
                />
              )}
            </div>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
              {state.activeWeek.score}%
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 pb-24 md:pb-10">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur md:hidden">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-[11px] font-bold text-white">
              12
            </div>
            <span className="text-sm font-bold text-slate-900">Sprint12</span>
            {syncing && (
              <span
                title="同期中"
                className="h-2 w-2 animate-pulse rounded-full bg-indigo-500"
              />
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 tabular-nums">
              {weekLabel} ・ {state.activeWeek.score}%
            </span>
            <button
              type="button"
              aria-label="通知設定"
              onClick={() => setNotifOpen(true)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 active:scale-95"
            >
              <Bell className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-8">
          {tab === "today" && (
            <TodayView
              cycle={state.cycle}
              activeWeek={state.activeWeek}
              tactics={state.activeWeekTactics}
              today={state.today}
              yesterday={state.yesterday}
              todayDayOfWeek={state.todayDayOfWeek}
              cycleDayNumber={state.cycleDayNumber}
              todayJournal={state.todayJournal}
              yesterdayJournal={state.yesterdayJournal}
              onToggleTactic={handleToggleTactic}
              onMoveTacticDay={handleMoveTacticDay}
              onMoveTacticsToToday={handleMoveTacticsToToday}
              onAddTactic={handleAddTactic}
              onSaveJournal={handleSaveJournal}
            />
          )}

          {tab === "week" && (
            <WeekView
              cycle={state.cycle}
              activeWeek={state.activeWeek}
              tactics={state.activeWeekTactics}
              today={state.today}
              todayDayOfWeek={state.todayDayOfWeek}
              onToggleTactic={handleToggleTactic}
              onMoveTacticDay={handleMoveTacticDay}
              onAddTactic={handleAddTactic}
              onDeleteTactic={handleDeleteTactic}
            />
          )}

          {tab === "wam" && (
            <WamView
              cycle={state.cycle}
              activeWeek={state.activeWeek}
              weeks={state.weeks}
              allJournals={state.allJournals}
              onSaveWeekReview={handleSaveWeekReview}
              onCompleteWeek={async (weekId, options) => {
                const ok = await handleCompleteWeek(weekId, options);
                if (ok) setTab("today");
              }}
            />
          )}

          {tab === "roadmap" && (
            <RoadmapView
              cycle={state.cycle}
              weeks={state.weeks}
              activeWeekNumber={state.activeWeek.weekNumber}
              onUpdateCycle={handleUpdateCycle}
              onUpdateWeekMilestone={handleUpdateWeekMilestone}
              onRestartCycle={async (cycleId) => {
                const ok = await handleRestartCycle(cycleId);
                if (ok) setTab("today");
              }}
              onStartNewCycle={() => setCreatingNewCycle(true)}
            />
          )}
        </div>
      </main>

      {/* Mobile Bottom 4-Tab Bar */}
      <nav className="fixed right-0 bottom-0 left-0 z-20 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="grid grid-cols-4">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition active:scale-95 ${
                  active ? "text-indigo-600" : "text-slate-500"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Undo Delete Toast */}
      {undoTactic && (
        <div className="fixed right-4 bottom-20 left-4 z-40 flex justify-center md:right-6 md:bottom-6 md:left-auto">
          <div className="flex w-full max-w-sm items-center justify-between gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg">
            <p className="min-w-0 truncate text-xs font-medium sm:text-sm">
              「{undoTactic.title}」を削除しました
            </p>
            <button
              type="button"
              onClick={handleUndoDelete}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-white/25 active:scale-95"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>元に戻す</span>
            </button>
          </div>
        </div>
      )}

      {/* Error Toast */}
      {errorToast && !undoTactic && (
        <div className="fixed right-4 bottom-20 left-4 z-40 flex justify-center md:right-6 md:bottom-6 md:left-auto">
          <div className="flex w-full max-w-sm items-center gap-2 rounded-2xl bg-rose-600 px-4 py-3 text-xs font-semibold text-white shadow-lg sm:text-sm">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorToast}</span>
          </div>
        </div>
      )}

      <NotificationModal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
      />
    </div>
  );
}
