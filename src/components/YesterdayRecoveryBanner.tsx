"use client";

import { useEffect, useState } from "react";
import { ArrowRight, History, PenLine, Save } from "lucide-react";
import { formatShortDate } from "@/lib/dates";
import type { JournalDto, TacticDto } from "@/types/sprint";

interface YesterdayRecoveryBannerProps {
  cycleId: number;
  cycleStartDate: string;
  today: string;
  yesterday: string;
  todayDayOfWeek: number;
  yesterdayJournal: JournalDto | null;
  tactics: TacticDto[];
  onSaveJournal: (date: string, content: string) => Promise<void>;
  onMoveTacticsToToday: (tacticIds: number[]) => Promise<void>;
}

export function YesterdayRecoveryBanner({
  cycleId,
  cycleStartDate,
  today,
  yesterday,
  todayDayOfWeek,
  yesterdayJournal,
  tactics,
  onSaveJournal,
  onMoveTacticsToToday,
}: YesterdayRecoveryBannerProps) {
  const skipKey = `sprint12:yesterday-skip:${cycleId}:${today}`;
  const [yesterdaySkipped, setYesterdaySkipped] = useState(false);
  const [editingYesterday, setEditingYesterday] = useState(false);
  const [yesterdayDraft, setYesterdayDraft] = useState("");
  const [savingYesterday, setSavingYesterday] = useState(false);
  const [movingYesterday, setMovingYesterday] = useState(false);

  useEffect(() => {
    try {
      setYesterdaySkipped(window.localStorage.getItem(skipKey) === "1");
    } catch {
      setYesterdaySkipped(false);
    }
  }, [skipKey]);

  const missingYesterdayJournal =
    !yesterdayJournal || yesterdayJournal.content.trim().length === 0;
  const yesterdayIncompleteTactics =
    todayDayOfWeek > 0
      ? tactics.filter(
          (t) => t.dayOfWeek === todayDayOfWeek - 1 && !t.completed,
        )
      : [];

  const shouldShow =
    today > cycleStartDate &&
    !yesterdaySkipped &&
    (missingYesterdayJournal || yesterdayIncompleteTactics.length > 0);

  if (!shouldShow) return null;

  function handleSkip() {
    setYesterdaySkipped(true);
    setEditingYesterday(false);
    try {
      window.localStorage.setItem(skipKey, "1");
    } catch {
      // ignore storage quota errors
    }
  }

  async function handleSave() {
    if (!yesterdayDraft.trim()) return;
    setSavingYesterday(true);
    try {
      await onSaveJournal(yesterday, yesterdayDraft);
      setEditingYesterday(false);
      setYesterdayDraft("");
    } finally {
      setSavingYesterday(false);
    }
  }

  async function handleMove() {
    const ids = yesterdayIncompleteTactics.map((t) => t.id);
    if (ids.length === 0) return;
    setMovingYesterday(true);
    try {
      await onMoveTacticsToToday(ids);
    } finally {
      setMovingYesterday(false);
    }
  }

  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-amber-900">
          <History className="h-4 w-4 shrink-0 text-amber-700" />
          <p className="text-sm font-bold">
            昨日（{formatShortDate(yesterday)}）の記録がまだです
          </p>
        </div>
        <button
          type="button"
          onClick={handleSkip}
          className="text-xs font-semibold text-amber-800/80 underline-offset-2 hover:text-amber-950 hover:underline"
        >
          昨日はスキップ
        </button>
      </div>

      <p className="mt-1 text-xs text-amber-800/90">
        {missingYesterdayJournal && yesterdayIncompleteTactics.length > 0
          ? `ジャーナル未記入・未完了の戦術 ${yesterdayIncompleteTactics.length} 件があります。気づいたときに1行だけでも拾っておけます。`
          : missingYesterdayJournal
            ? "ジャーナルが空欄です。1行だけでも残せます（気にせずスキップしてもOK）。"
            : `昨日の未完了戦術が ${yesterdayIncompleteTactics.length} 件残っています。`}
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        {missingYesterdayJournal && !editingYesterday && (
          <button
            type="button"
            onClick={() => setEditingYesterday(true)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 ring-1 ring-amber-300 transition hover:bg-amber-100/60 active:scale-95"
          >
            <PenLine className="h-3.5 w-3.5" />
            <span>昨日を1行書く</span>
          </button>
        )}

        {yesterdayIncompleteTactics.length > 0 && (
          <button
            type="button"
            disabled={movingYesterday}
            onClick={handleMove}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700 active:scale-95 disabled:opacity-50"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            <span>
              {movingYesterday
                ? "移動中..."
                : `未完了を今日へ移す（${yesterdayIncompleteTactics.length}件）`}
            </span>
          </button>
        )}
      </div>

      {editingYesterday && (
        <div className="mt-3 space-y-2 border-t border-amber-200/80 pt-3">
          <textarea
            value={yesterdayDraft}
            onChange={(e) => setYesterdayDraft(e.target.value)}
            rows={3}
            placeholder={`昨日（${formatShortDate(yesterday)}）のできたこと・詰まったことを1行で...`}
            className="w-full rounded-xl border border-amber-300 bg-white p-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingYesterday(false);
                setYesterdayDraft("");
              }}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-amber-100/70"
            >
              キャンセル
            </button>
            <button
              type="button"
              disabled={savingYesterday || !yesterdayDraft.trim()}
              onClick={handleSave}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingYesterday ? "保存中..." : "昨日分を保存"}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
