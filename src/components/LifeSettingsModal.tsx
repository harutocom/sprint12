"use client";

import { useEffect, useState } from "react";
import { Hourglass, Save, X } from "lucide-react";
import type { UserSettingsDto } from "@/types/sprint";

interface LifeSettingsModalProps {
  open: boolean;
  settings: UserSettingsDto;
  onClose: () => void;
  onSave: (payload: Partial<UserSettingsDto>) => Promise<boolean>;
}

export function LifeSettingsModal({
  open,
  settings,
  onClose,
  onSave,
}: LifeSettingsModalProps) {
  const [birthDate, setBirthDate] = useState(settings.birthDate ?? "");
  const [expectancy, setExpectancy] = useState(
    String(settings.lifeExpectancyYears),
  );
  const [showSeconds, setShowSeconds] = useState(settings.showSeconds);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setBirthDate(settings.birthDate ?? "");
    setExpectancy(String(settings.lifeExpectancyYears));
    setShowSeconds(settings.showSeconds);
  }, [open, settings]);

  if (!open) return null;

  function clampExpectancy(raw: string): number {
    const parsed = Math.round(Number(raw));
    if (!Number.isFinite(parsed) || parsed <= 0) return 80;
    return Math.max(30, Math.min(120, parsed));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clamped = clampExpectancy(expectancy);
    setExpectancy(String(clamped));
    setSaving(true);
    try {
      const ok = await onSave({
        birthDate: birthDate.trim() || null,
        lifeExpectancyYears: clamped,
        showSeconds,
      });
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4">
      <div className="w-full max-w-sm overflow-hidden rounded-t-2xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Hourglass className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">
              残り寿命カウントダウン設定
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="min-w-0">
            <label className="block text-xs font-semibold text-slate-700">
              生年月日
            </label>
            <input
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="mt-1 box-border block w-full min-w-0 max-w-full appearance-none rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              想定寿命（歳）
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={30}
              max={120}
              value={expectancy}
              onChange={(e) => setExpectancy(e.target.value)}
              onBlur={() => setExpectancy(String(clampExpectancy(expectancy)))}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 tabular-nums outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            />
            <p className="mt-1 text-[11px] text-slate-400">
              目安: 日本の平均寿命は 81〜87歳、健康寿命は 72〜75歳前後
            </p>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5">
            <div>
              <p className="text-sm font-medium text-slate-900">
                秒カウントを表示する
              </p>
              <p className="text-xs text-slate-500">
                OFFにすると「週・日・時間」の静かな表示になります
              </p>
            </div>
            <input
              type="checkbox"
              checked={showSeconds}
              onChange={(e) => setShowSeconds(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "保存中..." : "保存する"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
