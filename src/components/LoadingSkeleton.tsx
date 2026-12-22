"use client";

export function LoadingSkeleton() {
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
