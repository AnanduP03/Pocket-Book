"use client";

import { formatCurrency } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import type { HeroViewModel } from "../lib/hero-view-model";
import type { UpcomingBill } from "@/features/dashboard/lib/upcoming-bills";

type Props = {
  vm: HeroViewModel;
  /** Soonest renewal after today, for the "next:" hint. */
  next?: UpcomingBill | undefined;
  currency: string;
  locale: string;
};

/**
 * The single summary on the Bills screen: what's left to pay this month,
 * and a progress bar for how much of it is already paid. Dumb renderer —
 * every number comes from `vm` (see hero-view-model).
 */
export function MonthlySummary({ vm, next, currency, locale }: Props) {
  const { thisMonth } = vm;
  const progressPct =
    thisMonth.duePaise > 0
      ? Math.min(
          100,
          Math.round((thisMonth.paidPaise / thisMonth.duePaise) * 100),
        )
      : 0;
  const money = (paise: number) => formatCurrency(paise, currency, locale);
  const month = new Intl.DateTimeFormat(locale, { month: "long" }).format(
    new Date(),
  );
  const nextHint = next
    ? `next: ${next.name} ${next.daysAway === 1 ? "tomorrow" : `in ${next.daysAway} days`}`
    : null;

  return (
    <section
      aria-label="This month summary"
      className="rounded-[var(--radius-card)] border border-(--border) bg-(--surface) p-5"
    >
      <div aria-live="polite" className="flex items-baseline justify-between gap-3">
        <p className="text-sm text-(--muted)">
          {thisMonth.nothingDue
            ? `Nothing due in ${month}`
            : thisMonth.allPaid
              ? `All paid for ${month}`
              : `Still to pay in ${month}`}
        </p>
        {!thisMonth.nothingDue ? (
          <p className="pb-num text-xs text-(--muted)">{progressPct}% paid</p>
        ) : null}
      </div>
      <p
        className={cn(
          "pb-amount pb-num mt-1 text-4xl font-medium tracking-tight",
          thisMonth.allPaid ? "text-(--success-fg)" : "text-(--text)",
        )}
      >
        {money(thisMonth.remainingPaise)}
      </p>

      {!thisMonth.nothingDue ? (
        <div
          role="progressbar"
          aria-label="This month paid vs due"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-(--surface-2)"
        >
          <div
            className={cn(
              "h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none",
              thisMonth.allPaid ? "bg-(--series-free)" : "bg-(--series-fixed)",
            )}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      ) : null}

      {!thisMonth.nothingDue || nextHint ? (
        <p className="pb-num mt-2 truncate text-xs text-(--muted)">
          {!thisMonth.nothingDue
            ? `Paid ${money(thisMonth.paidPaise)} of ${money(thisMonth.duePaise)}`
            : null}
          {!thisMonth.nothingDue && nextHint ? " · " : null}
          {nextHint}
        </p>
      ) : null}
    </section>
  );
}
