import { thisMonthSummary } from "./this-month-summary";
import { annualOccurrences, ruleOf } from "./billing";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import type { PlainPayment } from "@/db/repositories/payments";

export type HeroViewModel = {
  thisMonth: {
    duePaise: number;
    paidPaise: number;
    remainingPaise: number;
    overdueCount: number;
    allPaid: boolean;
    nothingDue: boolean;
  };
  annual: {
    totalPaise: number;
    monthlyEquivPaise: number;
    monthlyBills: number;
    subscriptions: number;
  };
};

/**
 * Aggregates hero-card numbers so `FixedHeroCard` stays a dumb renderer.
 * Composes existing `thisMonthSummary` with an annual-outlay pass;
 * derives display flags (allPaid, nothingDue) here so the component
 * doesn't reinvent them.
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
  for (const f of items) {
    if (!f.isActive) continue;
    const occ = annualOccurrences(ruleOf(f), now);
    totalAnnualPaise += Math.round(occ * f.amountPaise);
    if (f.intervalUnit === "month" && f.intervalValue === 1) monthlyBills++;
    else subscriptions++;
  }

  return {
    thisMonth: {
      duePaise: tms.duePaise,
      paidPaise: tms.paidPaise,
      remainingPaise: tms.remainingPaise,
      overdueCount: tms.overdueCount,
      allPaid,
      nothingDue,
    },
    annual: {
      totalPaise: totalAnnualPaise,
      monthlyEquivPaise: Math.round(totalAnnualPaise / 12),
      monthlyBills,
      subscriptions,
    },
  };
}
