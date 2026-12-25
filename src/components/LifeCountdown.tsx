"use client";

import { useEffect, useState } from "react";
import { Hourglass } from "lucide-react";
import type { UserSettingsDto } from "@/types/sprint";

interface LifeCountdownProps {
  settings: UserSettingsDto;
  onOpenSettings: () => void;
  compact?: boolean;
}

interface RemainingParts {
  weeks: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
}

function calcRemaining(
  birthDate: string,
  lifeExpectancyYears: number,
  nowMs: number,
): RemainingParts {
  const [y, m, d] = birthDate.split("-").map(Number);
  // Treat target midnight in JST (+09:00)
  const targetMs = Date.UTC(y + lifeExpectancyYears, m - 1, d, -9, 0, 0);
  const diffSec = Math.floor((targetMs - nowMs) / 1000);
  if (diffSec <= 0) {
    return { weeks: 0, days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const secPerWeek = 7 * 86400;
  const weeks = Math.floor(diffSec / secPerWeek);
  const remAfterWeeks = diffSec % secPerWeek;
  const days = Math.floor(remAfterWeeks / 86400);
  const remAfterDays = remAfterWeeks % 86400;
  const hours = Math.floor(remAfterDays / 3600);
  const remAfterHours = remAfterDays % 3600;
  const minutes = Math.floor(remAfterHours / 60);
  const seconds = remAfterHours % 60;
  return { weeks, days, hours, minutes, seconds, expired: false };
}

export function LifeCountdown({
  settings,
  onOpenSettings,
  compact = false,
}: LifeCountdownProps) {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    if (!settings.birthDate) return;
    const intervalMs = settings.showSeconds ? 1000 : 60_000;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [settings.birthDate, settings.showSeconds]);

  if (!settings.birthDate) {
    return (
      <button
        type="button"
        onClick={onOpenSettings}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-100 active:scale-95 ${
          compact ? "" : "w-full justify-center py-2"
        }`}
      >
        <Hourglass className="h-3.5 w-3.5 text-slate-400" />
        <span>残り寿命を設定</span>
      </button>
    );
  }

  const remaining =
    nowMs !== null
      ? calcRemaining(settings.birthDate, settings.lifeExpectancyYears, nowMs)
      : null;

  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <button
      type="button"
      onClick={onOpenSettings}
      title="クリックして寿命設定を変更"
      className={`group rounded-xl border border-slate-200 bg-slate-50 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40 active:scale-[0.98] ${
        compact
          ? "inline-flex items-center gap-1.5 px-2.5 py-1"
          : "w-full px-3 py-2"
      }`}
    >
      {compact ? (
        <>
          <Hourglass className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
          <span className="truncate text-[11px] font-bold text-slate-800 tabular-nums">
            {!remaining
              ? "--"
              : remaining.expired
                ? "0週 0日"
                : settings.showSeconds
                  ? `${remaining.weeks.toLocaleString()}週 ${remaining.days}日 ${pad(remaining.hours)}:${pad(remaining.minutes)}:${pad(remaining.seconds)}`
                  : `${remaining.weeks.toLocaleString()}週 ${remaining.days}日 ${remaining.hours}時間`}
          </span>
        </>
      ) : (
        <div>
          <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">
            <Hourglass className="h-3 w-3 text-indigo-500" />
            <span>残り寿命（{settings.lifeExpectancyYears}歳目安）</span>
          </div>
          <p className="mt-1 text-xs font-bold text-slate-900 tabular-nums">
            {!remaining
              ? "--"
              : remaining.expired
                ? "0週 0日 00:00:00"
                : settings.showSeconds
                  ? `${remaining.weeks.toLocaleString()}週 ${remaining.days}日 ${pad(remaining.hours)}:${pad(remaining.minutes)}:${pad(remaining.seconds)}`
                  : `${remaining.weeks.toLocaleString()}週 ${remaining.days}日 ${remaining.hours}時間`}
          </p>
        </div>
      )}
    </button>
  );
}
