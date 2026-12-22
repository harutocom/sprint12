"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
import { computeScore, getWeekDates } from "@/lib/dates";
import type { AppStateResponse, JournalDto, TacticDto } from "@/types/sprint";
import { CycleSetupWizard, DatabaseSetupGuide } from "./CycleSetup";
import { NotificationModal } from "./NotificationModal";
import { RoadmapView } from "./RoadmapView";
import { TodayView } from "./TodayView";
import { WamView } from "./WamView";
import { WeekView } from "./WeekView";

type TabKey = "today" | "week" | "wam" | "roadmap";

interface PendingDelete {
  tactic: TacticDto;
  index: number;
  timerId: number;
}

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
const UNDO_TIMEOUT_MS = 3500;
const ERROR_TOAST_MS = 3500;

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

function recalcActiveWeek(
  prev: AppStateResponse,
  nextTactics: TacticDto[],
): AppStateResponse {
  if (!prev.activeWeek) return prev;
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
}

function sortTactics(list: TacticDto[]): TacticDto[] {
  return [...list].sort(
    (a, b) =>
      a.dayOfWeek - b.dayOfWeek || a.sortOrder - b.sortOrder || a.id - b.id,
  );
}

function applyJournalLocally(
  prev: AppStateResponse,
  date: string,
  content: string,
  savedJournal?: JournalDto,
): AppStateResponse {
  if (!prev.cycle) return prev;
  const entry: JournalDto = savedJournal ?? {
    id:
      prev.allJournals.find((j) => j.date === date)?.id ??
      -Math.floor(Date.now() % 1_000_000_000),
    cycleId: prev.cycle.id,
    date,
    content,
    updatedAt: new Date().toISOString(),
  };

  const exists = prev.allJournals.some((j) => j.date === date);
  const nextAllJournals = (
    exists
      ? prev.allJournals.map((j) => (j.date === date ? entry : j))
      : [...prev.allJournals, entry]
  ).sort((a, b) => a.date.localeCompare(b.date));

  const weekDateSet = prev.activeWeek
    ? new Set(getWeekDates(prev.cycle.startDate, prev.activeWeek.weekNumber))
    : new Set<string>();

  const nextState: AppStateResponse = {
    ...prev,
    allJournals: nextAllJournals,
    weekJournals: nextAllJournals.filter((j) => weekDateSet.has(j.date)),
    todayJournal: date === prev.today ? entry : prev.todayJournal,
    yesterdayJournal: date === prev.yesterday ? entry : prev.yesterdayJournal,
  };
  writeStateCache(nextState);
  return nextState;
}

function restoreJournalLocally(
  prev: AppStateResponse,
  date: string,
  previousEntry: JournalDto | undefined,
): AppStateResponse {
  if (!prev.cycle) return prev;
  const nextAllJournals = previousEntry
    ? prev.allJournals
        .map((j) => (j.date === date ? previousEntry : j))
        .concat(
          prev.allJournals.some((j) => j.date === date) ? [] : [previousEntry],
        )
        .sort((a, b) => a.date.localeCompare(b.date))
    : prev.allJournals.filter((j) => j.date !== date);

  const weekDateSet = prev.activeWeek
    ? new Set(getWeekDates(prev.cycle.startDate, prev.activeWeek.weekNumber))
    : new Set<string>();

  const nextState: AppStateResponse = {
    ...prev,
    allJournals: nextAllJournals,
    weekJournals: nextAllJournals.filter((j) => weekDateSet.has(j.date)),
    todayJournal:
      date === prev.today ? (previousEntry ?? null) : prev.todayJournal,
    yesterdayJournal:
      date === prev.yesterday ? (previousEntry ?? null) : prev.yesterdayJournal,
  };
  writeStateCache(nextState);
  return nextState;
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

  const [undoTactic, setUndoTactic] = useState<TacticDto | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  const hasCachedStateRef = useRef<boolean>(false);
  const tempIdRef = useRef<number>(-1);
  const pendingDeleteRef = useRef<PendingDelete | null>(null);
  const errorTimerRef = useRef<number | null>(null);

  const showErrorToast = useCallback((message: string) => {
    setErrorToast(message);
    if (errorTimerRef.current !== null) {
      window.clearTimeout(errorTimerRef.current);
    }
    errorTimerRef.current = window.setTimeout(() => {
      setErrorToast(null);
      errorTimerRef.current = null;
    }, ERROR_TOAST_MS);
  }, []);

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

  const commitDeleteRequest = useCallback(
    async (tactic: TacticDto, index: number) => {
      if (tactic.id < 0) return;
      try {
        const res = await fetch(`/api/tactics/${tactic.id}`, {
          method: "DELETE",
        });
        if (!res.ok) {
          throw new Error("DELETE failed");
        }
      } catch {
        setState((prev) => {
          if (!prev) return prev;
          if (prev.activeWeekTactics.some((t) => t.id === tactic.id)) {
            return prev;
          }
          const next = [...prev.activeWeekTactics];
          next.splice(Math.min(index, next.length), 0, tactic);
          return recalcActiveWeek(prev, sortTactics(next));
        });
        showErrorToast("削除に失敗したため元に戻しました");
      }
    },
    [showErrorToast],
  );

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

  useEffect(() => {
    return () => {
      if (errorTimerRef.current !== null) {
        window.clearTimeout(errorTimerRef.current);
      }
      const pending = pendingDeleteRef.current;
      if (pending) {
        window.clearTimeout(pending.timerId);
        pendingDeleteRef.current = null;
        if (pending.tactic.id > 0) {
          void fetch(`/api/tactics/${pending.tactic.id}`, {
            method: "DELETE",
            keepalive: true,
          });
        }
      }
    };
  }, []);

  async function handleToggleTactic(tactic: TacticDto) {
    const prevCompleted = tactic.completed;
    const nextCompleted = !prevCompleted;

    setState((prev) => {
      if (!prev || !prev.activeWeek) return prev;
      const nextTactics = prev.activeWeekTactics.map((t) =>
        t.id === tactic.id ? { ...t, completed: nextCompleted } : t,
      );
      return recalcActiveWeek(prev, nextTactics);
    });

    try {
      const res = await fetch(`/api/tactics/${tactic.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: nextCompleted }),
      });
      if (!res.ok) throw new Error("PATCH failed");
    } catch {
      setState((prev) => {
        if (!prev || !prev.activeWeek) return prev;
        const nextTactics = prev.activeWeekTactics.map((t) =>
          t.id === tactic.id ? { ...t, completed: prevCompleted } : t,
        );
        return recalcActiveWeek(prev, nextTactics);
      });
      showErrorToast("更新に失敗しました");
    }
  }

  async function handleMoveTacticDay(tacticId: number, newDay: number) {
    const prevDay = state?.activeWeekTactics.find(
      (t) => t.id === tacticId,
    )?.dayOfWeek;
    if (prevDay === undefined || prevDay === newDay) return;

    setState((prev) => {
      if (!prev || !prev.activeWeek) return prev;
      const nextTactics = sortTactics(
        prev.activeWeekTactics.map((t) =>
          t.id === tacticId ? { ...t, dayOfWeek: newDay } : t,
        ),
      );
      return recalcActiveWeek(prev, nextTactics);
    });

    try {
      const res = await fetch(`/api/tactics/${tacticId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dayOfWeek: newDay }),
      });
      if (!res.ok) throw new Error("PATCH failed");
    } catch {
      setState((prev) => {
        if (!prev || !prev.activeWeek) return prev;
        const nextTactics = sortTactics(
          prev.activeWeekTactics.map((t) =>
            t.id === tacticId ? { ...t, dayOfWeek: prevDay } : t,
          ),
        );
        return recalcActiveWeek(prev, nextTactics);
      });
      showErrorToast("曜日の移動に失敗しました");
    }
  }

  async function handleMoveTacticsToToday(tacticIds: number[]) {
    if (!state || tacticIds.length === 0) return;
    const idSet = new Set(tacticIds);
    const prevDays = new Map<number, number>();
    for (const t of state.activeWeekTactics) {
      if (idSet.has(t.id)) {
        prevDays.set(t.id, t.dayOfWeek);
      }
    }
    const targetDay = state.todayDayOfWeek;

    setState((prev) => {
      if (!prev || !prev.activeWeek) return prev;
      const nextTactics = sortTactics(
        prev.activeWeekTactics.map((t) =>
          idSet.has(t.id) ? { ...t, dayOfWeek: targetDay } : t,
        ),
      );
      return recalcActiveWeek(prev, nextTactics);
    });

    try {
      const responses = await Promise.all(
        tacticIds.map((id) =>
          fetch(`/api/tactics/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ dayOfWeek: targetDay }),
          }),
        ),
      );
      if (responses.some((r) => !r.ok)) throw new Error("PATCH failed");
    } catch {
      setState((prev) => {
        if (!prev || !prev.activeWeek) return prev;
        const nextTactics = sortTactics(
          prev.activeWeekTactics.map((t) =>
            prevDays.has(t.id) ? { ...t, dayOfWeek: prevDays.get(t.id)! } : t,
          ),
        );
        return recalcActiveWeek(prev, nextTactics);
      });
      showErrorToast("今日への移動に失敗しました");
    }
  }

  async function handleAddTactic(title: string, daysOfWeek: number[]) {
    if (!state?.activeWeek || daysOfWeek.length === 0) return;
    const weekId = state.activeWeek.id;
    const uniqueDays = Array.from(new Set(daysOfWeek)).sort((a, b) => a - b);
    const tempItems: TacticDto[] = uniqueDays.map((dayOfWeek) => {
      const tempId = tempIdRef.current--;
      return {
        id: tempId,
        weekId,
        title,
        dayOfWeek,
        completed: false,
        sortOrder: 0,
        createdAt: new Date().toISOString(),
      };
    });
    const tempIds = new Set(tempItems.map((t) => t.id));

    setState((prev) => {
      if (!prev || !prev.activeWeek) return prev;
      const nextTactics = sortTactics([
        ...prev.activeWeekTactics,
        ...tempItems,
      ]);
      return recalcActiveWeek(prev, nextTactics);
    });

    try {
      const res = await fetch("/api/tactics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          weekId,
          title,
          daysOfWeek: uniqueDays,
        }),
      });
      if (!res.ok) throw new Error("POST failed");
      const data = (await res.json()) as {
        tactics?: Array<{
          id: number;
          weekId: number;
          title: string;
          dayOfWeek: number;
          completed: boolean;
          sortOrder: number;
          createdAt: string;
        }>;
      };
      if (Array.isArray(data.tactics)) {
        const created: TacticDto[] = data.tactics.map((t) => ({
          ...t,
          createdAt:
            typeof t.createdAt === "string"
              ? t.createdAt
              : new Date().toISOString(),
        }));
        setState((prev) => {
          if (!prev || !prev.activeWeek) return prev;
          const withoutTemp = prev.activeWeekTactics.filter(
            (t) => !tempIds.has(t.id),
          );
          return recalcActiveWeek(
            prev,
            sortTactics([...withoutTemp, ...created]),
          );
        });
      }
    } catch {
      setState((prev) => {
        if (!prev || !prev.activeWeek) return prev;
        const nextTactics = prev.activeWeekTactics.filter(
          (t) => !tempIds.has(t.id),
        );
        return recalcActiveWeek(prev, nextTactics);
      });
      showErrorToast("戦術の追加に失敗しました");
    }
  }

  async function handleDeleteTactic(tacticId: number) {
    if (!state) return;
    const index = state.activeWeekTactics.findIndex((t) => t.id === tacticId);
    if (index === -1) return;
    const target = state.activeWeekTactics[index];

    // Commit any previous pending deletion immediately before queuing the new one
    if (pendingDeleteRef.current) {
      const prevPending = pendingDeleteRef.current;
      window.clearTimeout(prevPending.timerId);
      pendingDeleteRef.current = null;
      void commitDeleteRequest(prevPending.tactic, prevPending.index);
    }

    // Immediately remove from UI & cache
    setState((prev) => {
      if (!prev || !prev.activeWeek) return prev;
      const nextTactics = prev.activeWeekTactics.filter(
        (t) => t.id !== tacticId,
      );
      return recalcActiveWeek(prev, nextTactics);
    });

    setUndoTactic(target);
    const timerId = window.setTimeout(() => {
      pendingDeleteRef.current = null;
      setUndoTactic(null);
      void commitDeleteRequest(target, index);
    }, UNDO_TIMEOUT_MS);

    pendingDeleteRef.current = {
      tactic: target,
      index,
      timerId,
    };
  }

  function handleUndoDelete() {
    const pending = pendingDeleteRef.current;
    if (!pending) return;
    window.clearTimeout(pending.timerId);
    pendingDeleteRef.current = null;
    setUndoTactic(null);

    setState((prev) => {
      if (!prev) return prev;
      if (prev.activeWeekTactics.some((t) => t.id === pending.tactic.id)) {
        return prev;
      }
      const next = [...prev.activeWeekTactics];
      next.splice(Math.min(pending.index, next.length), 0, pending.tactic);
      return recalcActiveWeek(prev, sortTactics(next));
    });
  }

  async function handleSaveJournal(date: string, content: string) {
    if (!state?.cycle) return;
    const cycleId = state.cycle.id;
    const previousEntry = state.allJournals.find((j) => j.date === date);

    setState((prev) => applyJournalLocally(prev!, date, content));

    try {
      const res = await fetch("/api/journals", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cycleId,
          date,
          content,
        }),
      });
      if (!res.ok) throw new Error("ジャーナル保存失敗");
      const data = (await res.json()) as { journal?: JournalDto };
      if (data.journal) {
        setState((prev) =>
          prev ? applyJournalLocally(prev, date, content, data.journal) : prev,
        );
      }
    } catch (err) {
      setState((prev) =>
        prev ? restoreJournalLocally(prev, date, previousEntry) : prev,
      );
      showErrorToast("ジャーナルの保存に失敗しました");
      throw err;
    }
  }

  async function handleSaveWeekReview(weekId: number, reviewNote: string) {
    const prevNote = state?.weeks.find((w) => w.id === weekId)?.reviewNote ?? "";

    setState((prev) => {
      if (!prev) return prev;
      const nextState: AppStateResponse = {
        ...prev,
        activeWeek:
          prev.activeWeek?.id === weekId
            ? { ...prev.activeWeek, reviewNote }
            : prev.activeWeek,
        weeks: prev.weeks.map((w) =>
          w.id === weekId ? { ...w, reviewNote } : w,
        ),
      };
      writeStateCache(nextState);
      return nextState;
    });

    try {
      const res = await fetch(`/api/weeks/${weekId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewNote }),
      });
      if (!res.ok) throw new Error("PATCH failed");
    } catch {
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = {
          ...prev,
          activeWeek:
            prev.activeWeek?.id === weekId
              ? { ...prev.activeWeek, reviewNote: prevNote }
              : prev.activeWeek,
          weeks: prev.weeks.map((w) =>
            w.id === weekId ? { ...w, reviewNote: prevNote } : w,
          ),
        };
        writeStateCache(nextState);
        return nextState;
      });
      showErrorToast("振り返りメモの保存に失敗しました");
    }
  }

  async function handleCompleteWeek(
    weekId: number,
    options: {
      reviewNote: string;
      goalLagCurrent: string;
      carryOverTactics: boolean;
    },
  ) {
    try {
      const res = await fetch(`/api/weeks/${weekId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options),
      });
      if (!res.ok) throw new Error("POST failed");
      await fetchState();
      setTab("today");
    } catch {
      showErrorToast("週次レビューの確定に失敗しました");
    }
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
    const prevCycle = state?.cycle;
    if (!prevCycle || prevCycle.id !== cycleId) return;

    setState((prev) => {
      if (!prev || !prev.cycle) return prev;
      const nextState: AppStateResponse = {
        ...prev,
        cycle: { ...prev.cycle, ...payload },
      };
      writeStateCache(nextState);
      return nextState;
    });

    try {
      const res = await fetch(`/api/cycles/${cycleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("PATCH failed");
    } catch {
      setState((prev) => {
        if (!prev || !prev.cycle) return prev;
        const nextState: AppStateResponse = {
          ...prev,
          cycle: prevCycle,
        };
        writeStateCache(nextState);
        return nextState;
      });
      showErrorToast("目標・マイルストーンの保存に失敗しました");
    }
  }

  async function handleUpdateWeekMilestone(weekId: number, milestone: string) {
    const prevMilestone =
      state?.weeks.find((w) => w.id === weekId)?.milestone ?? "";

    setState((prev) => {
      if (!prev) return prev;
      const nextState: AppStateResponse = {
        ...prev,
        activeWeek:
          prev.activeWeek?.id === weekId
            ? { ...prev.activeWeek, milestone }
            : prev.activeWeek,
        weeks: prev.weeks.map((w) =>
          w.id === weekId ? { ...w, milestone } : w,
        ),
      };
      writeStateCache(nextState);
      return nextState;
    });

    try {
      const res = await fetch(`/api/weeks/${weekId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ milestone }),
      });
      if (!res.ok) throw new Error("PATCH failed");
    } catch {
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = {
          ...prev,
          activeWeek:
            prev.activeWeek?.id === weekId
              ? { ...prev.activeWeek, milestone: prevMilestone }
              : prev.activeWeek,
          weeks: prev.weeks.map((w) =>
            w.id === weekId ? { ...w, milestone: prevMilestone } : w,
          ),
        };
        writeStateCache(nextState);
        return nextState;
      });
      showErrorToast("週マイルストーンの保存に失敗しました");
    }
  }

  async function handleRestartCycle(cycleId: number) {
    try {
      const res = await fetch(`/api/cycles/${cycleId}/restart`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("POST failed");
      await fetchState();
      setTab("today");
    } catch {
      showErrorToast("仕切り直しに失敗しました");
    }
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
          className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white active:scale-95 transition"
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
              className="text-xs font-semibold text-slate-600 hover:text-slate-900 active:scale-95 transition"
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
              W{String(state.activeWeek.weekNumber).padStart(2, "0")} ・{" "}
              {state.activeWeek.score}%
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
