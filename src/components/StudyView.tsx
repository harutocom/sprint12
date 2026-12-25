"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Maximize2,
  Pause,
  Pencil,
  Play,
  Plus,
  Settings,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { addDays, formatShortDate, getMondayOfWeek } from "@/lib/dates";
import {
  computeWeekStudyStats,
  formatMinutes,
  formatMinutesCompact,
  formatTimerClock,
} from "@/lib/study";
import type { StudyLogDto, StudySubjectDto } from "@/types/sprint";

const TIMER_STORAGE_KEY = "sprint12:study-timer:v1";

interface StoredTimer {
  subjectId: number;
  startedAt: number | null; // epoch ms when running, null when paused
  accumulatedMs: number;
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: "screen") => Promise<WakeLockSentinelLike>;
  };
}

function getTimerElapsedSeconds(
  timer: StoredTimer | null,
  now = Date.now(),
): number {
  if (!timer) return 0;
  const runningMs =
    timer.startedAt !== null ? Math.max(0, now - timer.startedAt) : 0;
  return Math.floor((timer.accumulatedMs + runningMs) / 1000);
}

interface StudyViewProps {
  subjects: StudySubjectDto[];
  logs: StudyLogDto[];
  today: string;
  yesterday: string;
  onAddSubject: (payload: {
    title: string;
    weeklyGoalMinutes: number;
    nextNote?: string;
  }) => Promise<void>;
  onUpdateSubject: (
    subjectId: number,
    payload: Partial<{
      title: string;
      weeklyGoalMinutes: number;
      nextNote: string;
    }>,
  ) => Promise<void>;
  onDeleteSubject: (subjectId: number) => Promise<void>;
  onAddLog: (payload: {
    subjectId: number;
    date: string;
    minutes: number;
    memo: string;
    nextNote: string;
  }) => Promise<void>;
  onDeleteLog: (logId: number) => Promise<void>;
}

function readStoredTimer(): StoredTimer | null {
  try {
    const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredTimer>;
    if (typeof parsed?.subjectId !== "number" || parsed.subjectId <= 0) {
      return null;
    }
    const accumulatedMs =
      typeof parsed.accumulatedMs === "number" &&
      Number.isFinite(parsed.accumulatedMs) &&
      parsed.accumulatedMs >= 0
        ? parsed.accumulatedMs
        : 0;
    const startedAt =
      parsed.startedAt === null
        ? null
        : typeof parsed.startedAt === "number" && parsed.startedAt > 0
          ? parsed.startedAt
          : null;
    if (startedAt === null && accumulatedMs === 0) return null;
    return { subjectId: parsed.subjectId, startedAt, accumulatedMs };
  } catch {
    return null;
  }
}

function writeStoredTimer(timer: StoredTimer | null) {
  try {
    if (!timer) {
      window.localStorage.removeItem(TIMER_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(timer));
  } catch {
    // ignore storage errors
  }
}

export function StudyView({
  subjects,
  logs,
  today,
  yesterday,
  onAddSubject,
  onUpdateSubject,
  onDeleteSubject,
  onAddLog,
  onDeleteLog,
}: StudyViewProps) {
  const [mode, setMode] = useState<"timer" | "manual">("timer");
  const [selectedSubjectId, setSelectedSubjectId] = useState<number>(
    subjects[0]?.id ?? 0,
  );

  // Timer state (persisted in localStorage)
  const [activeTimer, setActiveTimer] = useState<StoredTimer | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [focusMode, setFocusMode] = useState(false);
  const [showFocusNextNote, setShowFocusNextNote] = useState(false);
  const [pendingTimerLog, setPendingTimerLog] = useState<{
    subjectId: number;
    minutes: string;
    memo: string;
    nextNote: string;
  } | null>(null);
  const [showTimerNextNote, setShowTimerNextNote] = useState(false);

  // Manual log state
  const [manualDate, setManualDate] = useState<"today" | "yesterday">("today");
  const [manualMinutes, setManualMinutes] = useState("30");
  const [manualMemo, setManualMemo] = useState("");
  const [manualNextNote, setManualNextNote] = useState("");
  const [showManualNextNote, setShowManualNextNote] = useState(false);
  const [savingLog, setSavingLog] = useState(false);

  // Subject form & edit state
  const [newSubjectTitle, setNewSubjectTitle] = useState("");
  const [newSubjectGoal, setNewSubjectGoal] = useState("180");
  const [addingSubject, setAddingSubject] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editGoal, setEditGoal] = useState("180");
  const [editNextNote, setEditNextNote] = useState("");
  const [savingSubject, setSavingSubject] = useState(false);

  // Subject manage mode & log list sub-view state
  const [managingSubjects, setManagingSubjects] = useState(false);
  const [showLogList, setShowLogList] = useState(false);
  const [logFilterSubjectId, setLogFilterSubjectId] = useState<number | "all">(
    "all",
  );
  const [expandedLogIds, setExpandedLogIds] = useState<Set<number>>(
    () => new Set(),
  );

  // Hydrate timer from localStorage
  useEffect(() => {
    const saved = readStoredTimer();
    if (saved) {
      setActiveTimer(saved);
      setSelectedSubjectId(saved.subjectId);
      setElapsedSeconds(getTimerElapsedSeconds(saved));
    }
  }, []);

  // Tick live timer every second while running
  useEffect(() => {
    if (!activeTimer) {
      setElapsedSeconds(0);
      return;
    }
    const tick = () => {
      setElapsedSeconds(getTimerElapsedSeconds(activeTimer));
    };
    tick();
    if (activeTimer.startedAt === null) return;
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeTimer]);

  // Keep screen awake & allow Escape to exit while Focus Mode is open
  useEffect(() => {
    if (!focusMode || !activeTimer) return;
    let cancelled = false;
    let sentinel: WakeLockSentinelLike | null = null;
    const nav = navigator as NavigatorWithWakeLock;

    const acquireWakeLock = async () => {
      if (!nav.wakeLock || cancelled) return;
      try {
        const nextSentinel = await nav.wakeLock.request("screen");
        if (cancelled) {
          void nextSentinel.release().catch(() => {});
        } else {
          sentinel = nextSentinel;
        }
      } catch {
        // Ignore unsupported environments or rejected wake lock requests
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void acquireWakeLock();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFocusMode(false);
      }
    };

    void acquireWakeLock();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("keydown", handleKeyDown);
      if (sentinel) {
        void sentinel.release().catch(() => {});
      }
    };
  }, [focusMode, activeTimer]);

  // Ensure selectedSubjectId points to a valid active subject
  useEffect(() => {
    if (subjects.length === 0) {
      setSelectedSubjectId(0);
      return;
    }
    if (!subjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(subjects[0].id);
    }
  }, [subjects, selectedSubjectId]);

  const currentMonday = getMondayOfWeek(today);
  const currentWeekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(currentMonday, i)),
    [currentMonday],
  );
  const weekStats = useMemo(
    () => computeWeekStudyStats(subjects, logs, currentWeekDates),
    [subjects, logs, currentWeekDates],
  );
  const todayMinutes = useMemo(
    () =>
      logs
        .filter(
          (l) =>
            l.date === today && subjects.some((s) => s.id === l.subjectId),
        )
        .reduce((sum, l) => sum + l.minutes, 0),
    [logs, today, subjects],
  );

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects],
  );

  const persistedSubjects = subjects.filter((s) => s.id > 0);

  function handleStartTimer() {
    if (!selectedSubjectId || selectedSubjectId < 0) return;
    const timer: StoredTimer = {
      subjectId: selectedSubjectId,
      startedAt: Date.now(),
      accumulatedMs: 0,
    };
    writeStoredTimer(timer);
    setActiveTimer(timer);
    setElapsedSeconds(0);
    setPendingTimerLog(null);
    setShowTimerNextNote(false);
  }

  function handlePauseTimer() {
    if (!activeTimer || activeTimer.startedAt === null) return;
    const now = Date.now();
    const next: StoredTimer = {
      subjectId: activeTimer.subjectId,
      startedAt: null,
      accumulatedMs:
        activeTimer.accumulatedMs + Math.max(0, now - activeTimer.startedAt),
    };
    writeStoredTimer(next);
    setActiveTimer(next);
    setElapsedSeconds(getTimerElapsedSeconds(next, now));
  }

  function handleResumeTimer() {
    if (!activeTimer || activeTimer.startedAt !== null) return;
    const next: StoredTimer = {
      subjectId: activeTimer.subjectId,
      startedAt: Date.now(),
      accumulatedMs: activeTimer.accumulatedMs,
    };
    writeStoredTimer(next);
    setActiveTimer(next);
  }

  function handleStopTimer() {
    if (!activeTimer) return;
    const elapsed = getTimerElapsedSeconds(activeTimer);
    const suggestedMinutes = Math.max(1, Math.round(elapsed / 60));
    writeStoredTimer(null);
    setFocusMode(false);
    setShowFocusNextNote(false);
    setPendingTimerLog({
      subjectId: activeTimer.subjectId,
      minutes: String(suggestedMinutes),
      memo: "",
      nextNote: "",
    });
    setActiveTimer(null);
    setElapsedSeconds(0);
    setShowTimerNextNote(false);
  }

  function handleDiscardTimer() {
    writeStoredTimer(null);
    setFocusMode(false);
    setShowFocusNextNote(false);
    setActiveTimer(null);
    setElapsedSeconds(0);
    setPendingTimerLog(null);
    setShowTimerNextNote(false);
  }

  async function handleSaveTimerLog(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingTimerLog) return;
    const mins = Math.round(Number(pendingTimerLog.minutes));
    if (!Number.isFinite(mins) || mins < 1 || mins > 1440) return;
    setSavingLog(true);
    try {
      await onAddLog({
        subjectId: pendingTimerLog.subjectId,
        date: today,
        minutes: mins,
        memo: pendingTimerLog.memo,
        nextNote: pendingTimerLog.nextNote,
      });
      setPendingTimerLog(null);
      setShowTimerNextNote(false);
    } finally {
      setSavingLog(false);
    }
  }

  async function handleSaveManualLog(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSubjectId || selectedSubjectId < 0) return;
    const mins = Math.round(Number(manualMinutes));
    if (!Number.isFinite(mins) || mins < 1 || mins > 1440) return;
    setSavingLog(true);
    try {
      await onAddLog({
        subjectId: selectedSubjectId,
        date: manualDate === "today" ? today : yesterday,
        minutes: mins,
        memo: manualMemo,
        nextNote: manualNextNote,
      });
      setManualMemo("");
      setManualNextNote("");
      setShowManualNextNote(false);
    } finally {
      setSavingLog(false);
    }
  }

  async function handleCreateSubject(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newSubjectTitle.trim();
    if (!trimmed) return;
    const goal = Number(newSubjectGoal);
    const weeklyGoalMinutes =
      Number.isFinite(goal) && goal >= 0 ? Math.min(10080, Math.round(goal)) : 180;
    setAddingSubject(true);
    try {
      await onAddSubject({ title: trimmed, weeklyGoalMinutes });
      setNewSubjectTitle("");
    } finally {
      setAddingSubject(false);
    }
  }

  function startEditSubject(s: StudySubjectDto) {
    setEditingSubjectId(s.id);
    setEditTitle(s.title);
    setEditGoal(String(s.weeklyGoalMinutes));
    setEditNextNote(s.nextNote);
  }

  async function handleSaveSubjectEdit(e: React.FormEvent, subjectId: number) {
    e.preventDefault();
    const trimmed = editTitle.trim();
    if (!trimmed) return;
    const parsedGoal = Number(editGoal);
    const weeklyGoalMinutes =
      Number.isFinite(parsedGoal) && parsedGoal >= 0
        ? Math.min(10080, Math.round(parsedGoal))
        : 0;
    setSavingSubject(true);
    try {
      await onUpdateSubject(subjectId, {
        title: trimmed,
        weeklyGoalMinutes,
        nextNote: editNextNote,
      });
      setEditingSubjectId(null);
    } finally {
      setSavingSubject(false);
    }
  }

  function openLogList(subjectId: number | "all") {
    setLogFilterSubjectId(subjectId);
    setShowLogList(true);
  }

  function toggleLogDetail(id: number) {
    setExpandedLogIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const filteredLogs = useMemo(
    () =>
      logFilterSubjectId === "all"
        ? logs
        : logs.filter((l) => l.subjectId === logFilterSubjectId),
    [logs, logFilterSubjectId],
  );
  const filteredLogTotalMinutes = useMemo(
    () => filteredLogs.reduce((sum, l) => sum + l.minutes, 0),
    [filteredLogs],
  );
  const selectedFilterSubject =
    logFilterSubjectId === "all"
      ? undefined
      : subjectMap.get(logFilterSubjectId);

  const timerSubject = activeTimer
    ? subjectMap.get(activeTimer.subjectId)
    : pendingTimerLog
      ? subjectMap.get(pendingTimerLog.subjectId)
      : undefined;

  return (
    <div className="space-y-4">
      {showLogList ? (
        <>
          {/* Log List Header */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowLogList(false)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-95"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>戻る</span>
                </button>
                <h1 className="text-sm font-bold text-slate-900">
                  学習ログ一覧
                </h1>
              </div>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {filteredLogs.length}件・{formatMinutes(filteredLogTotalMinutes)}
              </span>
            </div>

            {/* Subject Filter Pills */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setLogFilterSubjectId("all")}
                className={`rounded-full px-3 py-1 text-xs font-bold transition active:scale-95 ${
                  logFilterSubjectId === "all"
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                すべて
              </button>
              {subjects.map((s) => {
                const active = logFilterSubjectId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setLogFilterSubjectId(s.id)}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition active:scale-95 ${
                      active
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {s.title}
                  </button>
                );
              })}
            </div>

            {/* Quiet Next-Note for Selected Subject */}
            {selectedFilterSubject?.nextNote && (
              <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <span className="font-semibold text-slate-400">
                  次にやること:{" "}
                </span>
                {selectedFilterSubject.nextNote}
              </div>
            )}
          </section>

          {/* Filtered Logs */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            {filteredLogs.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                該当する学習ログはありません
              </p>
            ) : (
              <ul className="space-y-2">
                {filteredLogs.map((log) => {
                  const subject = subjectMap.get(log.subjectId);
                  return (
                    <li
                      key={log.id}
                      className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5"
                    >
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span className="font-medium text-slate-500 tabular-nums">
                              {formatShortDate(log.date)}
                            </span>
                            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                              {subject?.title ?? "削除済み科目"}
                            </span>
                            <span className="font-bold tabular-nums text-slate-900">
                              {formatMinutes(log.minutes)}
                            </span>
                          </div>
                          {log.memo && (
                            <p className="mt-1 text-xs leading-relaxed text-slate-700">
                              {log.memo}
                            </p>
                          )}
                          {log.nextNote && (
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                              <span className="font-semibold text-slate-400">
                                次:{" "}
                              </span>
                              {log.nextNote}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          aria-label="削除"
                          onClick={() => void onDeleteLog(log.id)}
                          className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      ) : (
        <>
          {/* Weekly Study Progress Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-slate-900">今週の学習時間</p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              今日: {formatMinutes(todayMinutes)}
            </p>
          </div>
          <div className="text-right">
            <span className="text-xl font-bold tabular-nums text-indigo-700">
              {formatMinutes(weekStats.totalMinutes)}
            </span>
            {weekStats.goalMinutes > 0 && (
              <span className="ml-1.5 text-xs font-medium text-slate-500 tabular-nums">
                / {formatMinutes(weekStats.goalMinutes)}（{weekStats.rawScore}%）
              </span>
            )}
          </div>
        </div>
        <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              weekStats.rawScore >= 100 ? "bg-emerald-500" : "bg-indigo-600"
            }`}
            style={{ width: `${weekStats.score}%` }}
          />
        </div>
      </section>

      {/* Timer / Manual Input Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setMode("timer")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                mode === "timer"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>タイマー</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("manual")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                mode === "manual"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>手動入力</span>
            </button>
          </div>

          {activeTimer &&
            (activeTimer.startedAt !== null ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700">
                <span className="h-2 w-2 animate-pulse rounded-full bg-indigo-600" />
                <span>計測中</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                <span>一時停止中</span>
              </span>
            ))}
        </div>

        {persistedSubjects.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-6 text-center text-xs text-slate-500">
            まず下の「科目管理」から学習する科目を1つ追加してください。
          </p>
        ) : (
          <div className="space-y-3">
            {/* Subject Selector (hidden only while completing pending timer log) */}
            {!pendingTimerLog && (
              <div>
                <p className="mb-1.5 text-[11px] font-semibold text-slate-500">
                  科目
                </p>
                {persistedSubjects.length <= 5 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {persistedSubjects.map((s) => {
                      const active = selectedSubjectId === s.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          disabled={Boolean(activeTimer)}
                          onClick={() => setSelectedSubjectId(s.id)}
                          className={`rounded-xl px-3 py-1.5 text-xs font-bold ring-1 transition active:scale-95 disabled:opacity-60 ${
                            active
                              ? "bg-slate-900 text-white ring-slate-900"
                              : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          {s.title}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <select
                    value={selectedSubjectId}
                    disabled={Boolean(activeTimer)}
                    onChange={(e) => setSelectedSubjectId(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 disabled:opacity-60"
                  >
                    {persistedSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* TIMER MODE */}
            {mode === "timer" && (
              <>
                {pendingTimerLog ? (
                  <form
                    onSubmit={handleSaveTimerLog}
                    className="space-y-2.5 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-indigo-900">
                        {timerSubject?.title ?? "科目"} の記録を保存
                      </p>
                      <span className="text-[11px] font-medium text-indigo-700">
                        計測終了
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="shrink-0 text-xs font-semibold text-slate-600">
                        時間（分）
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={1440}
                        value={pendingTimerLog.minutes}
                        onChange={(e) =>
                          setPendingTimerLog({
                            ...pendingTimerLog,
                            minutes: e.target.value,
                          })
                        }
                        className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold tabular-nums text-slate-900 outline-none focus:border-indigo-500"
                      />
                    </div>

                    <input
                      type="text"
                      value={pendingTimerLog.memo}
                      onChange={(e) =>
                        setPendingTimerLog({
                          ...pendingTimerLog,
                          memo: e.target.value,
                        })
                      }
                      placeholder="やったこと（1行メモ・任意）"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                    />

                    <div>
                      <button
                        type="button"
                        onClick={() => setShowTimerNextNote((v) => !v)}
                        className="text-[11px] font-medium text-slate-500 hover:text-slate-800 hover:underline"
                      >
                        {showTimerNextNote
                          ? "「次にやること」を閉じる"
                          : "＋ 次にやることを控えめに残す（任意）"}
                      </button>
                      {showTimerNextNote && (
                        <input
                          type="text"
                          value={pendingTimerLog.nextNote}
                          onChange={(e) =>
                            setPendingTimerLog({
                              ...pendingTimerLog,
                              nextNote: e.target.value,
                            })
                          }
                          placeholder="次回ここから再開（前回メモに静かに保存）"
                          className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 outline-none focus:border-slate-400"
                        />
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={handleDiscardTimer}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        破棄
                      </button>
                      <button
                        type="submit"
                        disabled={savingLog}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 active:scale-95 disabled:opacity-40"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>記録する</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col items-center gap-3 rounded-xl bg-slate-50 py-5">
                    <p className="font-mono text-4xl font-bold tracking-tight tabular-nums text-slate-900">
                      {formatTimerClock(elapsedSeconds)}
                    </p>
                    {activeTimer && timerSubject && (
                      <p className="text-xs font-medium text-slate-500">
                        {timerSubject.title}{" "}
                        {activeTimer.startedAt !== null
                          ? "を計測中（タブを閉じても継続）"
                          : "を一時停止中"}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-center gap-2 px-3">
                      {!activeTimer ? (
                        <button
                          type="button"
                          onClick={handleStartTimer}
                          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-6 text-sm font-bold text-white transition hover:bg-indigo-700 active:scale-95"
                        >
                          <Play className="h-4 w-4 fill-current" />
                          <span>開始</span>
                        </button>
                      ) : (
                        <>
                          {activeTimer.startedAt !== null ? (
                            <button
                              type="button"
                              onClick={handlePauseTimer}
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-800 transition hover:bg-slate-100 active:scale-95"
                            >
                              <Pause className="h-4 w-4" />
                              <span>一時停止</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={handleResumeTimer}
                              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white transition hover:bg-indigo-700 active:scale-95"
                            >
                              <Play className="h-4 w-4 fill-current" />
                              <span>再開</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleStopTimer}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white transition hover:bg-slate-800 active:scale-95"
                          >
                            <Square className="h-3.5 w-3.5 fill-current" />
                            <span>終了して記録</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFocusMode(true);
                              setShowFocusNextNote(false);
                            }}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100 active:scale-95"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                            <span>集中画面</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleDiscardTimer}
                            className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-500 hover:bg-slate-100"
                          >
                            リセット
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* MANUAL MODE */}
            {mode === "manual" && (
              <form onSubmit={handleSaveManualLog} className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setManualDate("today")}
                      className={`rounded-md px-2.5 py-1 transition ${
                        manualDate === "today"
                          ? "bg-slate-900 text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      今日 ({formatShortDate(today)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setManualDate("yesterday")}
                      className={`rounded-md px-2.5 py-1 transition ${
                        manualDate === "yesterday"
                          ? "bg-amber-600 text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      昨日
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    {[15, 30, 60].map((inc) => (
                      <button
                        key={inc}
                        type="button"
                        onClick={() =>
                          setManualMinutes((prev) => {
                            const cur = Number(prev);
                            const next =
                              (Number.isFinite(cur) && cur > 0 ? cur : 0) + inc;
                            return String(Math.min(1440, next));
                          })
                        }
                        className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700 transition hover:bg-slate-200 active:scale-95"
                      >
                        +{inc}分
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={1440}
                      value={manualMinutes}
                      onChange={(e) => setManualMinutes(e.target.value)}
                      className="min-h-10 w-20 rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-semibold tabular-nums text-slate-900 outline-none focus:border-indigo-500"
                    />
                    <span className="text-xs font-semibold text-slate-500">
                      分
                    </span>
                  </div>
                  <input
                    type="text"
                    value={manualMemo}
                    onChange={(e) => setManualMemo(e.target.value)}
                    placeholder="やったこと（1行メモ・任意）"
                    className="min-h-10 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowManualNextNote((v) => !v)}
                    className="text-[11px] font-medium text-slate-500 hover:text-slate-800 hover:underline"
                  >
                    {showManualNextNote
                      ? "「次にやること」を閉じる"
                      : "＋ 次にやることを控えめに残す（任意）"}
                  </button>
                  {showManualNextNote && (
                    <input
                      type="text"
                      value={manualNextNote}
                      onChange={(e) => setManualNextNote(e.target.value)}
                      placeholder="次回ここから再開（前回メモに静かに保存）"
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs text-slate-700 outline-none focus:border-slate-400"
                    />
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingLog}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white transition hover:bg-slate-800 active:scale-95 disabled:opacity-40"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>記録する</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </section>

      {/* Subjects List Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">科目管理</h2>
          {subjects.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setManagingSubjects((prev) => {
                  const next = !prev;
                  if (!next) setEditingSubjectId(null);
                  return next;
                });
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition active:scale-95 ${
                managingSubjects
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {managingSubjects ? (
                <span>完了</span>
              ) : (
                <>
                  <Settings className="h-3.5 w-3.5" />
                  <span>管理</span>
                </>
              )}
            </button>
          )}
        </div>

        {subjects.length === 0 ? (
          <p className="mb-3 rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-400">
            まだ科目がありません
          </p>
        ) : (
          <ul className={`space-y-2 ${managingSubjects ? "mb-4" : ""}`}>
            {subjects.map((s) => {
              const weekMins = weekStats.bySubject.get(s.id) ?? 0;
              const pct =
                s.weeklyGoalMinutes > 0
                  ? Math.min(100, Math.round((weekMins / s.weeklyGoalMinutes) * 100))
                  : 0;

              if (managingSubjects && editingSubjectId === s.id) {
                return (
                  <li
                    key={s.id}
                    className="rounded-xl border border-indigo-200 bg-indigo-50/30 p-3"
                  >
                    <form
                      onSubmit={(e) => void handleSaveSubjectEdit(e, s.id)}
                      className="space-y-2.5"
                    >
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="科目名"
                          autoFocus
                          className="min-h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-indigo-500"
                        />
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] font-semibold text-slate-500">
                            週目標
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={10080}
                            value={editGoal}
                            onChange={(e) => setEditGoal(e.target.value)}
                            className="min-h-9 w-20 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold tabular-nums text-slate-900 outline-none focus:border-indigo-500"
                          />
                          <span className="text-[11px] text-slate-500">分</span>
                        </div>
                      </div>

                      <input
                        type="text"
                        value={editNextNote}
                        onChange={(e) => setEditNextNote(e.target.value)}
                        placeholder="次にやることメモ（控えめ表示・任意）"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 outline-none focus:border-slate-400"
                      />

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingSubjectId(null)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>キャンセル</span>
                        </button>
                        <button
                          type="submit"
                          disabled={savingSubject || !editTitle.trim()}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>保存</span>
                        </button>
                      </div>
                    </form>
                  </li>
                );
              }

              if (managingSubjects) {
                return (
                  <li
                    key={s.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="text-sm font-bold text-slate-900">
                            {s.title}
                          </span>
                          <span className="text-[11px] font-semibold tabular-nums text-indigo-700">
                            週 {formatMinutesCompact(weekMins)}
                            {s.weeklyGoalMinutes > 0
                              ? ` / ${formatMinutesCompact(s.weeklyGoalMinutes)}`
                              : ""}
                          </span>
                          {s.id > 0 && (
                            <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 tabular-nums">
                              累計{formatMinutesCompact(s.totalMinutes)}
                            </span>
                          )}
                        </div>

                        {s.weeklyGoalMinutes > 0 && (
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                pct >= 100 ? "bg-emerald-500" : "bg-indigo-500"
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        aria-label="編集"
                        disabled={s.id < 0}
                        onClick={() => startEditSubject(s)}
                        className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-30"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        aria-label="削除"
                        onClick={() => void onDeleteSubject(s.id)}
                        className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              }

              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => openLogList(s.id)}
                    className="flex w-full items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 text-left transition hover:border-slate-200 hover:bg-slate-100/70 active:scale-[0.99]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-sm font-bold text-slate-900">
                          {s.title}
                        </span>
                        <span className="text-[11px] font-semibold tabular-nums text-indigo-700">
                          週 {formatMinutesCompact(weekMins)}
                          {s.weeklyGoalMinutes > 0
                            ? ` / ${formatMinutesCompact(s.weeklyGoalMinutes)}`
                            : ""}
                        </span>
                        {s.id > 0 && (
                          <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 tabular-nums">
                            累計{formatMinutesCompact(s.totalMinutes)}
                          </span>
                        )}
                      </div>

                      {s.weeklyGoalMinutes > 0 && (
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              pct >= 100 ? "bg-emerald-500" : "bg-indigo-500"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {(managingSubjects || subjects.length === 0) && (
          <form onSubmit={handleCreateSubject} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newSubjectTitle}
              onChange={(e) => setNewSubjectTitle(e.target.value)}
              placeholder="新しい科目（例: 英語・SQL）"
              className="min-h-10 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-indigo-500"
            />
            <div className="flex items-center gap-1">
              <span className="text-[11px] font-semibold text-slate-500">
                週目標
              </span>
              <input
                type="number"
                min={0}
                max={10080}
                step={30}
                value={newSubjectGoal}
                onChange={(e) => setNewSubjectGoal(e.target.value)}
                className="min-h-10 w-20 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold tabular-nums text-slate-900 outline-none focus:border-indigo-500"
              />
              <span className="text-[11px] text-slate-500">分</span>
            </div>
            <button
              type="submit"
              disabled={addingSubject || !newSubjectTitle.trim()}
              className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-95 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              <span>追加</span>
            </button>
          </form>
        )}
      </section>

      {/* Recent Logs Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">最近のログ</h2>
          {logs.length > 0 && (
            <button
              type="button"
              onClick={() => openLogList("all")}
              className="text-[11px] font-semibold text-indigo-600 hover:underline"
            >
              すべて見る ({logs.length}) →
            </button>
          )}
        </div>

        {logs.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            まだ学習ログがありません
          </p>
        ) : (
          <ul className="space-y-2">
            {logs.slice(0, 5).map((log) => {
              const subject = subjectMap.get(log.subjectId);
              const hasNext = Boolean(log.nextNote);
              const expanded = expandedLogIds.has(log.id);
              return (
                <li
                  key={log.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-medium text-slate-500 tabular-nums">
                          {formatShortDate(log.date)}
                        </span>
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">
                          {subject?.title ?? "削除済み科目"}
                        </span>
                        <span className="font-bold tabular-nums text-slate-900">
                          {formatMinutes(log.minutes)}
                        </span>
                      </div>
                      {log.memo && (
                        <p className="mt-0.5 truncate text-xs text-slate-700">
                          {log.memo}
                        </p>
                      )}
                    </div>

                    {hasNext && (
                      <button
                        type="button"
                        onClick={() => toggleLogDetail(log.id)}
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-200/70 hover:text-slate-700"
                      >
                        <span>詳細</span>
                        {expanded ? (
                          <ChevronUp className="h-3 w-3" />
                        ) : (
                          <ChevronDown className="h-3 w-3" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      aria-label="削除"
                      onClick={() => void onDeleteLog(log.id)}
                      className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {hasNext && expanded && (
                    <p className="mt-1.5 rounded-lg border border-slate-200/70 bg-white px-2.5 py-1.5 text-[11px] text-slate-600">
                      <span className="font-semibold text-slate-400">
                        次にやること:{" "}
                      </span>
                      {log.nextNote}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
        </>
      )}

      {/* Full-Screen Focus Mode Overlay (Opt-in, Option A) */}
      {focusMode && activeTimer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="集中タイマー"
          className="fixed inset-0 z-50 flex flex-col justify-between bg-slate-950 px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-white"
        >
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setFocusMode(false)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3.5 text-xs font-semibold text-slate-200 transition hover:bg-white/15 active:scale-95"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>通常画面へ</span>
            </button>

            {activeTimer.startedAt !== null ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-3 py-1 text-[11px] font-bold text-indigo-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-indigo-400" />
                <span>計測中</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 text-[11px] font-bold text-amber-300">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                <span>一時停止中</span>
              </span>
            )}
          </div>

          {/* Center Clock & Controls */}
          <div className="flex flex-col items-center gap-6 text-center">
            <p className="text-base font-bold tracking-wide text-slate-300 sm:text-lg">
              {timerSubject?.title ?? "学習中"}
            </p>
            <p className="font-mono text-6xl font-bold tracking-tight tabular-nums text-white sm:text-7xl">
              {formatTimerClock(elapsedSeconds)}
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
              {activeTimer.startedAt !== null ? (
                <button
                  type="button"
                  onClick={handlePauseTimer}
                  className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-white/10 px-6 text-sm font-bold text-white transition hover:bg-white/20 active:scale-95"
                >
                  <Pause className="h-4 w-4" />
                  <span>一時停止</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleResumeTimer}
                  className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-indigo-500 px-6 text-sm font-bold text-white transition hover:bg-indigo-400 active:scale-95"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>再開</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleStopTimer}
                className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-white px-6 text-sm font-bold text-slate-950 transition hover:bg-slate-200 active:scale-95"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>終了して記録</span>
              </button>
            </div>
          </div>

          {/* Bottom Quiet Next-Note Toggle */}
          <div className="flex min-h-12 flex-col items-center justify-end gap-2 text-center">
            {timerSubject?.nextNote && (
              <>
                <button
                  type="button"
                  onClick={() => setShowFocusNextNote((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-400 transition hover:bg-white/5 hover:text-slate-200"
                >
                  <span>
                    {showFocusNextNote
                      ? "次にやることを閉じる"
                      : "次にやることを見る"}
                  </span>
                  {showFocusNextNote ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
                {showFocusNextNote && (
                  <p className="max-w-md rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs leading-relaxed text-slate-300">
                    {timerSubject.nextNote}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
