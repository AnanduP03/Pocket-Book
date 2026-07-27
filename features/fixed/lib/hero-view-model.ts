import { thisMonthSummary } from "./this-month-summary";
import { annualOccurrences, deriveStatus, ruleOf } from "./billing";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import type { PlainPayment } from "@/db/repositories/payments";

export type AnnualCategorySlice = {
  categoryId: string;
  paise: number;
};

export type HeroViewModel = {
  thisMonth: {
    duePaise: number;
    paidPaise: number;
    remainingPaise: number;
    overdueCount: number;
    upcomingCount: number;
    allPaid: boolean;
    nothingDue: boolean;
  };
  annual: {
    totalPaise: number;
    monthlyEquivPaise: number;
    monthlyBills: number;
    subscriptions: number;
    /** Annual spend split by category, largest first. Drives the
     *  AnnualSummary breakdown bars. */
    byCategory: AnnualCategorySlice[];
  };
};

/**
 * Aggregates hero-card numbers so the summary components stay dumb
 * renderers. Composes existing `thisMonthSummary` with an annual-outlay
 * pass; derives display flags (allPaid, nothingDue) here so the
 * components don't reinvent them.
 */
export function heroViewModel(
  items: PlainFixedExpense[],
  monthPayments: PlainPayment[],
  now: Date = new Date(),
): HeroViewModel {
  const tms = thisMonthSummary(items, monthPayments, now);
  const nothingDue = tms.duePaise === 0;
  const allPaid = !nothingDue && tms.remainingPaise === 0;

  let totalAnnualPaise = 0;
  let monthlyBills = 0;
  let subscriptions = 0;
  let upcomingCount = 0;
  const byCategoryMap = new Map<string, number>();

  for (const f of items) {
    const rule = ruleOf(f);
    const status = deriveStatus(
      rule,
      f.lastPaidDate ? new Date(f.lastPaidDate) : null,
      now,
      f.isActive,
      f.skippedCycles ?? null,
    );
    if (status === "upcoming") upcomingCount++;

    if (!f.isActive) continue;
    const annualPaise = Math.round(
      annualOccurrences(rule, now) * f.amountPaise,
    );
    totalAnnualPaise += annualPaise;
    byCategoryMap.set(
      f.categoryId,
      (byCategoryMap.get(f.categoryId) ?? 0) + annualPaise,
    );
    if (f.intervalUnit === "month" && f.intervalValue === 1) monthlyBills++;
    else subscriptions++;
  }

  const byCategory: AnnualCategorySlice[] = [...byCategoryMap.entries()]
    .map(([categoryId, paise]) => ({ categoryId, paise }))
    .sort((a, b) => b.paise - a.paise);

  return {
    thisMonth: {
      duePaise: tms.duePaise,
      paidPaise: tms.paidPaise,
      remainingPaise: tms.remainingPaise,
      overdueCount: tms.overdueCount,
      upcomingCount,
      allPaid,
      nothingDue,
    },
    annual: {
      totalPaise: totalAnnualPaise,
      monthlyEquivPaise: Math.round(totalAnnualPaise / 12),
      monthlyBills,
      subscriptions,
      byCategory,
    },
  };
}
