"use client";

import type { RecurringCost } from "../lib/recurring-cost";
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
  /** The user's day, so the month named is their month. */
  today?: Date | undefined;
  /** Smoothed cost of active bills (features/fixed/lib/recurring-cost). */
  cost?: RecurringCost | undefined;
};

/**
 * The single summary on the Bills screen: what's left to pay this month,
 * and a progress bar for how much of it is already paid. Dumb renderer —
 * every number comes from `vm` (see hero-view-model).
 */
export function MonthlySummary({ vm, next, currency, locale, today, cost }: Props) {
  const { thisMonth } = vm;
  const progressPct =
    thisMonth.duePaise > 0
      ? Math.min(
          100,
          // Floor: 99.6 % must not read "100% paid" while money is owed.
          Math.floor((thisMonth.paidPaise / thisMonth.duePaise) * 100),
        )
      : 0;
  const money = (paise: number) => formatCurrency(paise, currency, locale);
  const month = new Intl.DateTimeFormat(locale, {
    month: "long",
    timeZone: "UTC",
  }).format(today ?? new Date());
  const nextHint = next
    ? `next: ${next.name} ${next.daysAway === 1 ? "tomorrow" : `in ${next.daysAway} days`}`
    : null;

  return (
    <section
      aria-label="This month summary"
      className="rounded-card border border-(--border) bg-(--surface) p-5"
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
          thisMonth.allPaid ? "text-(--success-text)" : "text-(--text)",
        )}
      >
        {money(thisMonth.remainingPaise)}
      </p>
      {thisMonth.arrearsPaise > 0 ? (
        <p className="pb-num mt-1 text-xs text-(--warning-text)">
          Includes {money(thisMonth.arrearsPaise)} overdue from earlier months
        </p>
      ) : null}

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
              "pb-bar h-full rounded-full",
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

      {cost && cost.activeCount > 0 ? (
        <p className="pb-num mt-3 border-t border-(--border) pt-3 text-xs text-(--muted)">
          {cost.activeCount} active {cost.activeCount === 1 ? "bill costs" : "bills cost"} about{" "}
          <span className="text-(--text)">{money(cost.yearlyPaise)} a year</span>
          {" "}({money(cost.monthlyPaise)} a month on average)
        </p>
      ) : null}
    </section>
  );
}
