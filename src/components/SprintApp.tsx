"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Map as MapIcon,
} from "lucide-react";
import { computeScore } from "@/lib/dates";
import type { AppStateResponse, TacticDto } from "@/types/sprint";
import { CycleSetupWizard, DatabaseSetupGuide } from "./CycleSetup";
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

const STATE_CACHE_KEY = "sprint12:state:v3";

function readStateCache(): AppStateResponse | null {
  try {
    const raw = window.localStorage.getItem(STATE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppStateResponse;
    if (!parsed || typeof parsed.configured !== "boolean") return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStateCache(data: AppStateResponse | null) {
  try {
    if (!data) {
      window.localStorage.removeItem(STATE_CACHE_KEY);
      return;
    }
    window.localStorage.setItem(STATE_CACHE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

function LoadingSkeleton() {
  return (
    <div className="min-h-dvh md:flex">
      <aside className="hidden w-56 shrink-0 flex-col border-r border-slate-200 bg-white px-4 py-6 md:flex">
        <div className="mb-8 flex items-center gap-2.5 px-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
            12
          </div>
          <div>
            <p className="text-sm font-bold leading-none text-slate-900">
              Sprint12
            </p>
            <div className="mt-1.5 h-3 w-12 animate-pulse rounded bg-slate-200" />
          </div>
        </div>
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-10 w-full animate-pulse rounded-xl bg-slate-100"
            />
          ))}
        </div>
      </aside>

      <main className="flex-1 pb-24 md:pb-10">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur md:hidden">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-[11px] font-bold text-white">
              12
            </div>
            <span className="text-sm font-bold text-slate-900">Sprint12</span>
          </div>
          <div className="h-6 w-20 animate-pulse rounded-lg bg-slate-200" />
        </header>

        <div className="mx-auto max-w-5xl space-y-5 px-4 py-5 sm:px-6 sm:py-8">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="h-5 w-36 animate-pulse rounded-lg bg-slate-200" />
            <div className="mt-3 h-5 w-3/4 animate-pulse rounded bg-slate-200" />
            <div className="mt-5 h-8 w-24 animate-pulse rounded bg-slate-200" />
            <div className="mt-2 h-3 w-full animate-pulse rounded-full bg-slate-200" />
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" />
            <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" />
          </div>
        </div>
      </main>
    </div>
  );
}

export function SprintApp() {
  const [tab, setTab] = useState<TabKey>("today");
  const [state, setState] = useState<AppStateResponse | null>(null);
  const [dbConfigured, setDbConfigured] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [creatingNewCycle, setCreatingNewCycle] = useState<boolean>(false);
  const [notifOpen, setNotifOpen] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const hasCachedStateRef = useRef<boolean>(false);

  const fetchState = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (res.status === 503) {
        writeStateCache(null);
        hasCachedStateRef.current = false;
        setDbConfigured(false);
        setState(null);
        setError(null);
        return;
      }
      if (!res.ok) {
        throw new Error("状態の取得に失敗しました");
      }
      const data = (await res.json()) as AppStateResponse;
      writeStateCache(data);
      hasCachedStateRef.current = true;
      setDbConfigured(true);
      setState(data);
      setError(null);
    } catch (err) {
      if (!hasCachedStateRef.current) {
        setError(err instanceof Error ? err.message : "読み込みエラー");
      }
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    const cached = readStateCache();
    if (cached) {
      hasCachedStateRef.current = true;
      setState(cached);
      setDbConfigured(cached.configured);
      setLoading(false);
    }
    void fetchState();
  }, [fetchState]);

  async function handleToggleTactic(tactic: TacticDto) {
    const nextCompleted = !tactic.completed;

    // Optimistic update for crisp 1-tap feedback
    setState((prev) => {
      if (!prev || !prev.activeWeek) return prev;
      const nextTactics = prev.activeWeekTactics.map((t) =>
        t.id === tactic.id ? { ...t, completed: nextCompleted } : t,
      );
      const completedCount = nextTactics.filter((t) => t.completed).length;
      const totalCount = nextTactics.length;
      const nextScore = computeScore(completedCount, totalCount);
      const nextState: AppStateResponse = {
        ...prev,
        activeWeekTactics: nextTactics,
        activeWeek: {
          ...prev.activeWeek,
          completedTactics: completedCount,
          totalTactics: totalCount,
          score: nextScore,
        },
        weeks: prev.weeks.map((w) =>
          w.id === prev.activeWeek?.id
            ? {
                ...w,
                completedTactics: completedCount,
                totalTactics: totalCount,
                score: nextScore,
              }
            : w,
        ),
      };
      writeStateCache(nextState);
      return nextState;
    });

    await fetch(`/api/tactics/${tactic.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed: nextCompleted }),
    });
    await fetchState();
  }

  async function handleMoveTacticDay(tacticId: number, newDay: number) {
    await fetch(`/api/tactics/${tacticId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dayOfWeek: newDay }),
    });
    await fetchState();
  }

  async function handleMoveTacticsToToday(tacticIds: number[]) {
    if (!state) return;
    await Promise.all(
      tacticIds.map((id) =>
        fetch(`/api/tactics/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dayOfWeek: state.todayDayOfWeek }),
        }),
      ),
    );
    await fetchState();
  }

  async function handleAddTactic(title: string, daysOfWeek: number[]) {
    if (!state?.activeWeek) return;
    await fetch("/api/tactics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        weekId: state.activeWeek.id,
        title,
        daysOfWeek,
      }),
    });
    await fetchState();
  }

  async function handleDeleteTactic(tacticId: number) {
    await fetch(`/api/tactics/${tacticId}`, {
      method: "DELETE",
    });
    await fetchState();
  }

  async function handleSaveJournal(date: string, content: string) {
    if (!state?.cycle) return;
    const res = await fetch("/api/journals", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        cycleId: state.cycle.id,
        date,
        content,
      }),
    });
    if (!res.ok) throw new Error("ジャーナル保存失敗");
    await fetchState();
  }

  async function handleSaveWeekReview(weekId: number, reviewNote: string) {
    await fetch(`/api/weeks/${weekId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reviewNote }),
    });
    await fetchState();
  }

  async function handleCompleteWeek(
    weekId: number,
    options: {
      reviewNote: string;
      goalLagCurrent: string;
      carryOverTactics: boolean;
    },
  ) {
    await fetch(`/api/weeks/${weekId}/complete`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(options),
    });
    await fetchState();
    setTab("today");
  }

  async function handleUpdateCycle(
    cycleId: number,
    payload: Partial<{
      goalTitle: string;
      goalLagTarget: string;
      goalLagCurrent: string;
      month1Milestone: string;
      month2Milestone: string;
      month3Milestone: string;
    }>,
  ) {
    await fetch(`/api/cycles/${cycleId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    await fetchState();
  }

  async function handleUpdateWeekMilestone(weekId: number, milestone: string) {
    await fetch(`/api/weeks/${weekId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ milestone }),
    });
    await fetchState();
  }

  async function handleRestartCycle(cycleId: number) {
    await fetch(`/api/cycles/${cycleId}/restart`, {
      method: "POST",
    });
    await fetchState();
    setTab("today");
  }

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
          className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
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
              className="text-xs font-semibold text-slate-600 hover:text-slate-900"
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
              W{String(state.activeWeek.weekNumber).padStart(2, "0")} / 12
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
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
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
            className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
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
              W{String(state.activeWeek.weekNumber).padStart(2, "0")} ・{" "}
              {state.activeWeek.score}%
            </span>
            <button
              type="button"
              aria-label="通知設定"
              onClick={() => setNotifOpen(true)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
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
              onCompleteWeek={handleCompleteWeek}
            />
          )}

          {tab === "roadmap" && (
            <RoadmapView
              cycle={state.cycle}
              weeks={state.weeks}
              activeWeekNumber={state.activeWeek.weekNumber}
              onUpdateCycle={handleUpdateCycle}
              onUpdateWeekMilestone={handleUpdateWeekMilestone}
              onRestartCycle={handleRestartCycle}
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
                className={`flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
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

      <NotificationModal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
      />
    </div>
  );
}
