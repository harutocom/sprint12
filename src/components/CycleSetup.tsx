"use client";

import { useState } from "react";
import { Database, Rocket, Terminal } from "lucide-react";
import { getJstToday, getMondayOfWeek } from "@/lib/dates";

interface DatabaseSetupGuideProps {
  onRetry: () => void;
}

export function DatabaseSetupGuide({ onRetry }: DatabaseSetupGuideProps) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
          <Database className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
          Neon DB の接続設定が必要です
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          PCとスマホでデータを同期するため、環境変数{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
            DATABASE_URL
          </code>{" "}
          に Neon (PostgreSQL) の接続文字列を設定してください。
        </p>

        <div className="mt-6 space-y-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
          <div className="flex items-start gap-3">
            <Terminal className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <div className="space-y-2">
              <p className="font-semibold text-slate-900">セットアップ手順</p>
              <ol className="list-inside list-decimal space-y-1.5 text-xs leading-relaxed sm:text-sm">
                <li>
                  プロジェクト直下に{" "}
                  <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs border border-slate-200">
                    .env.local
                  </code>{" "}
                  を作成し、Neon の{" "}
                  <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs border border-slate-200">
                    DATABASE_URL
                  </code>{" "}
                  を設定
                </li>
                <li>
                  ターミナルで{" "}
                  <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs border border-slate-200">
                    npm run db:push
                  </code>{" "}
                  を実行してテーブルを作成
                </li>
                <li>開発サーバーを再起動して下のボタンで再接続</li>
              </ol>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onRetry}
          className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 sm:w-auto"
        >
          接続を再確認する
        </button>
      </div>
    </div>
  );
}

interface CycleSetupWizardProps {
  onCreated: () => Promise<void>;
}

export function CycleSetupWizard({ onCreated }: CycleSetupWizardProps) {
  const [title, setTitle] = useState("2026冬 Sprint12");
  const [goalTitle, setGoalTitle] = useState("");
  const [goalLagTarget, setGoalLagTarget] = useState("");
  const [goalLagCurrent, setGoalLagCurrent] = useState("");
  const [startDate, setStartDate] = useState(() =>
    getMondayOfWeek(getJstToday()),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !goalTitle.trim()) {
      setError("サイクル名と12週目標は必須です。");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/cycles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          goalTitle,
          goalLagTarget,
          goalLagCurrent,
          startDate,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "サイクルの作成に失敗しました");
      }
      await onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "エラーが発生しました");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-8 sm:py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <Rocket className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
          新しい12週間サイクルを始める
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          目標は<strong>1つだけ</strong>に絞ります。開始すると W01〜W12
          が自動作成されます。
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              サイクル名
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例：2026冬 12WY"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              12週目標（1つだけ）
            </label>
            <input
              type="text"
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              placeholder="例：TOEIC 650点に到達する / プロダクトを1本公開して運用する"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                12週後の達成基準（Lag目標）
              </label>
              <input
                type="text"
                value={goalLagTarget}
                onChange={(e) => setGoalLagTarget(e.target.value)}
                placeholder="例：本番IP 650点以上"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                現在のスタート地点（Lag現在地）
              </label>
              <input
                type="text"
                value={goalLagCurrent}
                onChange={(e) => setGoalLagCurrent(e.target.value)}
                placeholder="例：前回 495点"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              開始日（月曜推奨）
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              required
            />
          </div>

          {error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
          >
            {submitting ? "作成中..." : "W01 をスタートする"}
          </button>
        </form>
      </div>
    </div>
  );
}
