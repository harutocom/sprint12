"use client";

interface ScoreBarProps {
  score: number;
  completed: number;
  total: number;
  compact?: boolean;
}

export function ScoreBar({
  score,
  completed,
  total,
  compact = false,
}: ScoreBarProps) {
  const clamped = Math.max(0, Math.min(100, score));
  const reachedTarget = clamped >= 85;

  return (
    <div className="w-full">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span
            className={`${
              compact ? "text-xl" : "text-3xl"
            } font-bold tracking-tight tabular-nums ${
              reachedTarget ? "text-emerald-600" : "text-slate-900"
            }`}
          >
            {clamped}%
          </span>
          <span className="text-xs font-medium text-slate-500">
            ({completed}/{total} 戦術)
          </span>
        </div>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
            total === 0
              ? "bg-slate-100 text-slate-500"
              : reachedTarget
                ? "bg-emerald-50 text-emerald-700"
                : "bg-amber-50 text-amber-700"
          }`}
        >
          {total === 0
            ? "戦術未登録"
            : reachedTarget
              ? "85%達成"
              : "目標 85%"}
        </span>
      </div>

      <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            reachedTarget ? "bg-emerald-500" : "bg-indigo-600"
          }`}
          style={{ width: `${clamped}%` }}
        />
        {/* 85% threshold marker */}
        <div
          aria-hidden="true"
          title="目標ライン 85%"
          className="absolute top-0 bottom-0 w-0.5 bg-slate-900/50"
          style={{ left: "85%" }}
        />
      </div>
    </div>
  );
}
