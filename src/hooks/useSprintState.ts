"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyJournalLocally,
  readStateCache,
  recalcActiveWeek,
  restoreJournalLocally,
  sortHabits,
  sortTactics,
  sortTasks,
  toggleHabitLogLocally,
  writeStateCache,
} from "@/lib/state-cache";
import type {
  AppStateResponse,
  HabitDto,
  HabitKind,
  HabitLogDto,
  JournalDto,
  StudyLogDto,
  StudySubjectDto,
  TacticDto,
  TaskDto,
  TaskPriority,
  TaskRepeatRule,
  UserSettingsDto,
} from "@/types/sprint";

interface PendingDelete {
  tactic: TacticDto;
  index: number;
  timerId: number;
}

const UNDO_TIMEOUT_MS = 3500;
const ERROR_TOAST_MS = 3500;

export function useSprintState() {
  const [state, setState] = useState<AppStateResponse | null>(null);
  const [dbConfigured, setDbConfigured] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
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
    if (tactic.id < 0) return;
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
    if (tacticId < 0) return;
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
  ): Promise<boolean> {
    try {
      const res = await fetch(`/api/weeks/${weekId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options),
      });
      if (!res.ok) throw new Error("POST failed");
      await fetchState();
      return true;
    } catch {
      showErrorToast("週次レビューの確定に失敗しました");
      return false;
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

  async function handleRestartCycle(cycleId: number): Promise<boolean> {
    try {
      const res = await fetch(`/api/cycles/${cycleId}/restart`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("POST failed");
      await fetchState();
      return true;
    } catch {
      showErrorToast("仕切り直しに失敗しました");
      return false;
    }
  }

  async function handleUpdateSettings(
    payload: Partial<UserSettingsDto>,
  ): Promise<boolean> {
    const prevSettings = state?.settings;
    if (prevSettings) {
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = {
          ...prev,
          settings: { ...prev.settings, ...payload },
        };
        writeStateCache(nextState);
        return nextState;
      });
    }

    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("PUT failed");
      const data = (await res.json()) as { settings: UserSettingsDto };
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = {
          ...prev,
          settings: data.settings,
        };
        writeStateCache(nextState);
        return nextState;
      });
      return true;
    } catch {
      if (prevSettings) {
        setState((prev) => {
          if (!prev) return prev;
          const nextState: AppStateResponse = {
            ...prev,
            settings: prevSettings,
          };
          writeStateCache(nextState);
          return nextState;
        });
      }
      showErrorToast("設定の保存に失敗しました");
      return false;
    }
  }

  async function handleToggleHabitLog(
    habitId: number,
    date: string,
    nextCompleted: boolean,
  ) {
    const prevLog = state?.habitLogs.find(
      (l) => l.habitId === habitId && l.date === date,
    );
    setState((prev) =>
      prev ? toggleHabitLogLocally(prev, habitId, date, nextCompleted) : prev,
    );

    try {
      const res = await fetch("/api/habit-logs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ habitId, date, completed: nextCompleted }),
      });
      if (!res.ok) throw new Error("PUT failed");
      const data = (await res.json()) as { log?: HabitLogDto };
      if (data.log) {
        setState((prev) =>
          prev
            ? toggleHabitLogLocally(
                prev,
                habitId,
                date,
                nextCompleted,
                data.log,
              )
            : prev,
        );
      }
    } catch {
      setState((prev) =>
        prev
          ? toggleHabitLogLocally(
              prev,
              habitId,
              date,
              prevLog?.completed ?? false,
              prevLog,
            )
          : prev,
      );
      showErrorToast("記録の保存に失敗しました");
    }
  }

  async function handleAddHabit(
    kind: HabitKind,
    title: string,
    daysOfWeek: number[],
  ) {
    const trimmed = title.trim();
    if (!trimmed) return;
    const tempId = tempIdRef.current--;
    const sameKindMax = (state?.habits ?? [])
      .filter((h) => h.kind === kind)
      .reduce((m, h) => Math.max(m, h.sortOrder), -1);

    const tempHabit: HabitDto = {
      id: tempId,
      kind,
      title: trimmed,
      daysOfWeek: kind === "training" ? daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
      sortOrder: sameKindMax + 1,
      active: true,
      createdAt: new Date().toISOString(),
    };

    setState((prev) => {
      if (!prev) return prev;
      const nextState: AppStateResponse = {
        ...prev,
        habits: sortHabits([...prev.habits, tempHabit]),
      };
      writeStateCache(nextState);
      return nextState;
    });

    try {
      const res = await fetch("/api/habits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, title: trimmed, daysOfWeek }),
      });
      if (!res.ok) throw new Error("POST failed");
      const data = (await res.json()) as { habit?: HabitDto };
      if (data.habit) {
        const created = data.habit;
        setState((prev) => {
          if (!prev) return prev;
          const nextState: AppStateResponse = {
            ...prev,
            habits: sortHabits([
              ...prev.habits.filter((h) => h.id !== tempId),
              created,
            ]),
          };
          writeStateCache(nextState);
          return nextState;
        });
      }
    } catch {
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = {
          ...prev,
          habits: prev.habits.filter((h) => h.id !== tempId),
        };
        writeStateCache(nextState);
        return nextState;
      });
      showErrorToast("項目の追加に失敗しました");
    }
  }

  async function handleUpdateHabit(
    habitId: number,
    payload: Partial<{ title: string; daysOfWeek: number[] }>,
  ) {
    const prevHabit = state?.habits.find((h) => h.id === habitId);
    if (!prevHabit) return;

    setState((prev) => {
      if (!prev) return prev;
      const nextState: AppStateResponse = {
        ...prev,
        habits: prev.habits.map((h) =>
          h.id === habitId ? { ...h, ...payload } : h,
        ),
      };
      writeStateCache(nextState);
      return nextState;
    });

    if (habitId < 0) return;
    try {
      const res = await fetch(`/api/habits/${habitId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("PATCH failed");
    } catch {
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = {
          ...prev,
          habits: prev.habits.map((h) => (h.id === habitId ? prevHabit : h)),
        };
        writeStateCache(nextState);
        return nextState;
      });
      showErrorToast("項目の更新に失敗しました");
    }
  }

  async function handleDeleteHabit(habitId: number) {
    const prevHabits = state?.habits ?? [];
    setState((prev) => {
      if (!prev) return prev;
      const nextState: AppStateResponse = {
        ...prev,
        habits: prev.habits.filter((h) => h.id !== habitId),
      };
      writeStateCache(nextState);
      return nextState;
    });

    if (habitId < 0) return;
    try {
      const res = await fetch(`/api/habits/${habitId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("DELETE failed");
    } catch {
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = { ...prev, habits: prevHabits };
        writeStateCache(nextState);
        return nextState;
      });
      showErrorToast("項目の削除に失敗しました");
    }
  }

  async function handleReorderHabits(orderedIds: number[]) {
    const prevHabits = state?.habits ?? [];
    const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));

    setState((prev) => {
      if (!prev) return prev;
      const nextState: AppStateResponse = {
        ...prev,
        habits: sortHabits(
          prev.habits.map((h) =>
            orderMap.has(h.id) ? { ...h, sortOrder: orderMap.get(h.id)! } : h,
          ),
        ),
      };
      writeStateCache(nextState);
      return nextState;
    });

    if (orderedIds.some((id) => id < 0)) return;
    try {
      const res = await fetch("/api/habits/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderedIds }),
      });
      if (!res.ok) throw new Error("POST failed");
    } catch {
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = { ...prev, habits: prevHabits };
        writeStateCache(nextState);
        return nextState;
      });
      showErrorToast("並び替えの保存に失敗しました");
    }
  }

  async function handleAddTask(payload: {
    title: string;
    priority: TaskPriority;
    dueDate: string | null;
    dueHour: number | null;
    repeatRule: TaskRepeatRule;
    remindOffsetHours: number | null;
  }) {
    const trimmed = payload.title.trim();
    if (!trimmed) return;
    const tempId = tempIdRef.current--;
    const tempTask: TaskDto = {
      id: tempId,
      title: trimmed,
      priority: payload.priority,
      dueDate: payload.dueDate,
      dueHour: payload.dueHour,
      repeatRule: payload.repeatRule,
      remindOffsetHours: payload.remindOffsetHours,
      remindedAt: null,
      completed: false,
      completedAt: null,
      createdAt: new Date().toISOString(),
    };

    setState((prev) => {
      if (!prev) return prev;
      const nextState: AppStateResponse = {
        ...prev,
        tasks: sortTasks([...prev.tasks, tempTask]),
      };
      writeStateCache(nextState);
      return nextState;
    });

    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, title: trimmed }),
      });
      if (!res.ok) throw new Error("POST failed");
      const data = (await res.json()) as { task?: TaskDto };
      if (data.task) {
        const created = data.task;
        setState((prev) => {
          if (!prev) return prev;
          const nextState: AppStateResponse = {
            ...prev,
            tasks: sortTasks([
              ...prev.tasks.filter((t) => t.id !== tempId),
              created,
            ]),
          };
          writeStateCache(nextState);
          return nextState;
        });
      }
    } catch {
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = {
          ...prev,
          tasks: prev.tasks.filter((t) => t.id !== tempId),
        };
        writeStateCache(nextState);
        return nextState;
      });
      showErrorToast("タスクの追加に失敗しました");
    }
  }

  async function handleToggleTask(task: TaskDto) {
    if (task.id < 0) return;
    const nextCompleted = !task.completed;
    const prevTask = task;

    setState((prev) => {
      if (!prev) return prev;
      const nextState: AppStateResponse = {
        ...prev,
        tasks: sortTasks(
          prev.tasks.map((t) =>
            t.id === task.id
              ? {
                  ...t,
                  completed: nextCompleted,
                  completedAt: nextCompleted ? new Date().toISOString() : null,
                }
              : t,
          ),
        ),
      };
      writeStateCache(nextState);
      return nextState;
    });

    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: nextCompleted }),
      });
      if (!res.ok) throw new Error("PATCH failed");
      const data = (await res.json()) as {
        task?: TaskDto;
        nextTask?: TaskDto | null;
      };
      if (data.task || data.nextTask) {
        setState((prev) => {
          if (!prev) return prev;
          let list = prev.tasks.map((t) =>
            t.id === task.id && data.task ? data.task : t,
          );
          if (data.nextTask) {
            list = [...list, data.nextTask];
          }
          const nextState: AppStateResponse = {
            ...prev,
            tasks: sortTasks(list),
          };
          writeStateCache(nextState);
          return nextState;
        });
      }
    } catch {
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = {
          ...prev,
          tasks: sortTasks(
            prev.tasks.map((t) => (t.id === task.id ? prevTask : t)),
          ),
        };
        writeStateCache(nextState);
        return nextState;
      });
      showErrorToast("タスクの更新に失敗しました");
    }
  }

  async function handleUpdateTask(
    taskId: number,
    payload: Partial<{
      title: string;
      priority: TaskPriority;
      dueDate: string | null;
      dueHour: number | null;
      repeatRule: TaskRepeatRule;
      remindOffsetHours: number | null;
    }>,
  ) {
    const prevTask = state?.tasks.find((t) => t.id === taskId);
    if (!prevTask) return;

    setState((prev) => {
      if (!prev) return prev;
      const nextState: AppStateResponse = {
        ...prev,
        tasks: sortTasks(
          prev.tasks.map((t) => (t.id === taskId ? { ...t, ...payload } : t)),
        ),
      };
      writeStateCache(nextState);
      return nextState;
    });

    if (taskId < 0) return;
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("PATCH failed");
    } catch {
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = {
          ...prev,
          tasks: sortTasks(
            prev.tasks.map((t) => (t.id === taskId ? prevTask : t)),
          ),
        };
        writeStateCache(nextState);
        return nextState;
      });
      showErrorToast("タスクの更新に失敗しました");
    }
  }

  async function handleDeleteTask(taskId: number) {
    const prevTasks = state?.tasks ?? [];
    setState((prev) => {
      if (!prev) return prev;
      const nextState: AppStateResponse = {
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
      };
      writeStateCache(nextState);
      return nextState;
    });

    if (taskId < 0) return;
    try {
      const res = await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("DELETE failed");
    } catch {
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = { ...prev, tasks: prevTasks };
        writeStateCache(nextState);
        return nextState;
      });
      showErrorToast("タスクの削除に失敗しました");
    }
  }

  async function handleAddStudySubject(payload: {
    title: string;
    weeklyGoalMinutes: number;
    nextNote?: string;
  }) {
    const trimmed = payload.title.trim();
    if (!trimmed) return;
    const weeklyGoalMinutes = Math.max(
      0,
      Math.min(10080, Math.round(payload.weeklyGoalMinutes)),
    );
    const nextNote = payload.nextNote?.trim() ?? "";

    const tempId = tempIdRef.current--;
    const maxOrder = (state?.studySubjects ?? []).reduce(
      (m, s) => Math.max(m, s.sortOrder),
      -1,
    );
    const optimistic: StudySubjectDto = {
      id: tempId,
      title: trimmed,
      weeklyGoalMinutes,
      nextNote,
      sortOrder: maxOrder + 1,
      active: true,
      totalMinutes: 0,
      createdAt: new Date().toISOString(),
    };

    setState((prev) => {
      if (!prev) return prev;
      const nextState: AppStateResponse = {
        ...prev,
        studySubjects: [...prev.studySubjects, optimistic],
      };
      writeStateCache(nextState);
      return nextState;
    });

    try {
      const res = await fetch("/api/study/subjects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: trimmed,
          weeklyGoalMinutes,
          nextNote,
        }),
      });
      if (!res.ok) throw new Error("POST failed");
      const data = (await res.json()) as { subject?: StudySubjectDto };
      if (data.subject) {
        const saved = data.subject;
        setState((prev) => {
          if (!prev) return prev;
          const nextState: AppStateResponse = {
            ...prev,
            studySubjects: prev.studySubjects.map((s) =>
              s.id === tempId ? saved : s,
            ),
          };
          writeStateCache(nextState);
          return nextState;
        });
      }
    } catch {
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = {
          ...prev,
          studySubjects: prev.studySubjects.filter((s) => s.id !== tempId),
        };
        writeStateCache(nextState);
        return nextState;
      });
      showErrorToast("科目の追加に失敗しました");
    }
  }

  async function handleUpdateStudySubject(
    subjectId: number,
    payload: Partial<{
      title: string;
      weeklyGoalMinutes: number;
      nextNote: string;
    }>,
  ) {
    const prevSubject = state?.studySubjects.find((s) => s.id === subjectId);
    if (!prevSubject) return;

    setState((prev) => {
      if (!prev) return prev;
      const nextState: AppStateResponse = {
        ...prev,
        studySubjects: prev.studySubjects.map((s) =>
          s.id === subjectId ? { ...s, ...payload } : s,
        ),
      };
      writeStateCache(nextState);
      return nextState;
    });

    if (subjectId < 0) return;
    try {
      const res = await fetch(`/api/study/subjects/${subjectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("PATCH failed");
      const data = (await res.json()) as { subject?: StudySubjectDto };
      if (data.subject) {
        const saved = data.subject;
        setState((prev) => {
          if (!prev) return prev;
          const nextState: AppStateResponse = {
            ...prev,
            studySubjects: prev.studySubjects.map((s) =>
              s.id === subjectId ? saved : s,
            ),
          };
          writeStateCache(nextState);
          return nextState;
        });
      }
    } catch {
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = {
          ...prev,
          studySubjects: prev.studySubjects.map((s) =>
            s.id === subjectId ? prevSubject : s,
          ),
        };
        writeStateCache(nextState);
        return nextState;
      });
      showErrorToast("科目の更新に失敗しました");
    }
  }

  async function handleDeleteStudySubject(subjectId: number) {
    const prevSubjects = state?.studySubjects ?? [];
    setState((prev) => {
      if (!prev) return prev;
      const nextState: AppStateResponse = {
        ...prev,
        studySubjects: prev.studySubjects.filter((s) => s.id !== subjectId),
      };
      writeStateCache(nextState);
      return nextState;
    });

    if (subjectId < 0) return;
    try {
      const res = await fetch(`/api/study/subjects/${subjectId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("DELETE failed");
    } catch {
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = {
          ...prev,
          studySubjects: prevSubjects,
        };
        writeStateCache(nextState);
        return nextState;
      });
      showErrorToast("科目の削除に失敗しました");
    }
  }

  async function handleAddStudyLog(payload: {
    subjectId: number;
    date: string;
    minutes: number;
    memo: string;
    nextNote: string;
  }) {
    const minutes = Math.round(payload.minutes);
    if (payload.subjectId <= 0 || minutes < 1 || minutes > 1440) return;
    const memo = payload.memo.trim();
    const nextNote = payload.nextNote.trim();

    const prevSubjects = state?.studySubjects ?? [];
    const tempId = tempIdRef.current--;
    const optimistic: StudyLogDto = {
      id: tempId,
      subjectId: payload.subjectId,
      date: payload.date,
      minutes,
      memo,
      nextNote,
      createdAt: new Date().toISOString(),
    };

    setState((prev) => {
      if (!prev) return prev;
      const nextLogs = [optimistic, ...prev.studyLogs].sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.createdAt.localeCompare(a.createdAt),
      );
      const nextSubjects = prev.studySubjects.map((s) =>
        s.id === payload.subjectId
          ? {
              ...s,
              totalMinutes: s.totalMinutes + minutes,
              nextNote: nextNote ? nextNote : s.nextNote,
            }
          : s,
      );
      const nextState: AppStateResponse = {
        ...prev,
        studyLogs: nextLogs,
        studySubjects: nextSubjects,
      };
      writeStateCache(nextState);
      return nextState;
    });

    try {
      const res = await fetch("/api/study/logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectId: payload.subjectId,
          date: payload.date,
          minutes,
          memo,
          nextNote,
        }),
      });
      if (!res.ok) throw new Error("POST failed");
      const data = (await res.json()) as { log?: StudyLogDto };
      if (data.log) {
        const saved = data.log;
        setState((prev) => {
          if (!prev) return prev;
          const nextState: AppStateResponse = {
            ...prev,
            studyLogs: prev.studyLogs.map((l) => (l.id === tempId ? saved : l)),
          };
          writeStateCache(nextState);
          return nextState;
        });
      }
    } catch {
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = {
          ...prev,
          studyLogs: prev.studyLogs.filter((l) => l.id !== tempId),
          studySubjects: prevSubjects,
        };
        writeStateCache(nextState);
        return nextState;
      });
      showErrorToast("学習ログの保存に失敗しました");
    }
  }

  async function handleDeleteStudyLog(logId: number) {
    const prevLogs = state?.studyLogs ?? [];
    const prevSubjects = state?.studySubjects ?? [];
    const target = prevLogs.find((l) => l.id === logId);
    if (!target) return;

    setState((prev) => {
      if (!prev) return prev;
      const nextState: AppStateResponse = {
        ...prev,
        studyLogs: prev.studyLogs.filter((l) => l.id !== logId),
        studySubjects: prev.studySubjects.map((s) =>
          s.id === target.subjectId
            ? { ...s, totalMinutes: Math.max(0, s.totalMinutes - target.minutes) }
            : s,
        ),
      };
      writeStateCache(nextState);
      return nextState;
    });

    if (logId < 0) return;
    try {
      const res = await fetch(`/api/study/logs/${logId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("DELETE failed");
    } catch {
      setState((prev) => {
        if (!prev) return prev;
        const nextState: AppStateResponse = {
          ...prev,
          studyLogs: prevLogs,
          studySubjects: prevSubjects,
        };
        writeStateCache(nextState);
        return nextState;
      });
      showErrorToast("学習ログの削除に失敗しました");
    }
  }

  return {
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
    handleUpdateSettings,
    handleToggleHabitLog,
    handleAddHabit,
    handleUpdateHabit,
    handleDeleteHabit,
    handleReorderHabits,
    handleAddTask,
    handleToggleTask,
    handleUpdateTask,
    handleDeleteTask,
    handleAddStudySubject,
    handleUpdateStudySubject,
    handleDeleteStudySubject,
    handleAddStudyLog,
    handleDeleteStudyLog,
  };
}
