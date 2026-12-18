"use client";

import { formatCurrency } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import type { HeroViewModel } from "../lib/hero-view-model";

type Props = {
  vm: HeroViewModel;
  currency: string;
  locale: string;
};

/**
 * The single summary on the Bills screen: what's left to pay this month,
 * and a progress bar for how much of it is already paid. Dumb renderer —
 * every number comes from `vm` (see hero-view-model).
 */
export function MonthlySummary({ vm, currency, locale }: Props) {
  const { thisMonth } = vm;
  const progressPct =
    thisMonth.duePaise > 0
      ? Math.min(
          100,
          Math.round((thisMonth.paidPaise / thisMonth.duePaise) * 100),
        )
      : 0;

  const caption = thisMonth.nothingDue
    ? "Nothing due this month"
    : thisMonth.allPaid
      ? "All paid for this month"
      : "Remaining this month";

  const money = (paise: number) => formatCurrency(paise, currency, locale);

  return (
    <section
      aria-label="This month summary"
      className="rounded-[var(--radius-card)] border border-(--border) bg-(--surface) px-5 py-5"
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div aria-live="polite" className="flex min-w-0 flex-col gap-1">
            <p className="text-sm font-medium text-(--muted)">
              Still to pay · this month
            </p>
            <p
              className={cn(
                "font-display text-4xl tabular-nums tracking-tight",
                thisMonth.allPaid ? "text-(--success-fg)" : "text-(--text)",
              )}
            >
              {money(thisMonth.remainingPaise)}
            </p>
            <p className="text-sm text-(--muted)">{caption}</p>
          </div>
          {thisMonth.upcomingCount > 0 ? (
            <span className="shrink-0 rounded-full border border-(--border) bg-(--surface-2) px-2.5 py-1 text-caption font-medium tabular-nums text-(--muted)">
              {thisMonth.upcomingCount} upcoming
            </span>
          ) : null}
        </div>

        {!thisMonth.nothingDue ? (
          <>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-xs text-(--muted)">
                  Paid{" "}
                  <span className="tabular-nums text-(--text)">
                    {money(thisMonth.paidPaise)}
                  </span>{" "}
                  of{" "}
                  <span className="tabular-nums">
                    {money(thisMonth.duePaise)}
                  </span>
                </p>
                <p className="tabular-nums text-xs font-medium text-(--muted)">
                  {progressPct}%
                </p>
              </div>
              <div
                role="progressbar"
                aria-label="This month paid vs due"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2 w-full overflow-hidden rounded-full bg-(--surface-2)"
              >
                <div
                  className={cn(
                    "h-full transition-[width] duration-300 motion-reduce:transition-none",
                    thisMonth.allPaid ? "bg-(--success)" : "bg-(--accent)",
                  )}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
