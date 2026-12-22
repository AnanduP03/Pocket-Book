import { thisMonthSummary } from "./this-month-summary";
import { deriveStatus, ruleOf } from "./billing";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import type { PlainPayment } from "@/db/repositories/payments";

export type HeroViewModel = {
  thisMonth: {
    duePaise: number;
    paidPaise: number;
    remainingPaise: number;
    arrearsPaise: number;
    overdueCount: number;
    upcomingCount: number;
    allPaid: boolean;
    nothingDue: boolean;
  };
};

/**
 * Aggregates the Bills summary numbers so the component stays a dumb
 * renderer. Composes `thisMonthSummary` and derives display flags
 * (allPaid, nothingDue) here so the component doesn't reinvent them.
 */
export function heroViewModel(
  items: PlainFixedExpense[],
  monthPayments: PlainPayment[],
  /** The user's day as UTC midnight (todayInTimeZone). */
  now: Date,
): HeroViewModel {
  const tms = thisMonthSummary(items, monthPayments, now);
  const nothingDue = tms.duePaise === 0;
  const allPaid = !nothingDue && tms.remainingPaise === 0;

  let upcomingCount = 0;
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
  }

  return {
    thisMonth: {
      duePaise: tms.duePaise,
      paidPaise: tms.paidPaise,
      remainingPaise: tms.remainingPaise,
      arrearsPaise: tms.arrearsPaise,
      overdueCount: tms.overdueCount,
      upcomingCount,
      allPaid,
      nothingDue,
    },
  };
}
