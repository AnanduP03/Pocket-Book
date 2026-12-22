import { deriveStatus, ruleOf } from "./billing";
import { fixedSpendForMonth } from "./fixed-spend";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import type { PlainPayment } from "@/db/repositories/payments";

export type ThisMonthSummary = {
  /** Everything this month's bills come to: paid + still to pay. Equals
   *  Home's "Promised" (same engine, same inputs). */
  duePaise: number;
  /** Actual payments counted this month: this month's cycles, plus late
   *  payments for earlier cycles made this month. */
  paidPaise: number;
  /** Unpaid cycles this month plus arrears (overdue from earlier months). */
  remainingPaise: number;
  /** Part of remainingPaise owed from earlier months' cycles. */
  arrearsPaise: number;
  overdueCount: number;
};


/**
 * The Bills "Still to pay" card. A thin view over `fixedSpendForMonth`, the
 * one fixed-spend engine Home also uses, so the two screens can't disagree.
 *
 * `today` is the user's calendar day encoded as UTC midnight
 * (`todayInTimeZone`); the month is the one containing it, so the card
 * doesn't flip months at UTC midnight for users east or west of UTC.
 * `payments` must cover this month's cycles: `listPaymentsAttributedToRange`
 * for the month (extra rows are ignored).
 */
export function thisMonthSummary(
  items: PlainFixedExpense[],
  payments: PlainPayment[],
  today: Date,
): ThisMonthSummary {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  const monthStart = new Date(Date.UTC(y, m, 1));
  const nextMonthStart = new Date(Date.UTC(y, m + 1, 1));

  const spend = fixedSpendForMonth({
    monthStart,
    nextMonthStart,
    today,
    fixedItems: items,
    payments,
  });

  let overdueCount = 0;
  for (const f of items) {
    const status = deriveStatus(
      ruleOf(f),
      f.lastPaidDate ? new Date(f.lastPaidDate) : null,
      today,
      f.isActive,
      f.skippedCycles ?? null,
    );
    if (status === "overdue") overdueCount++;
  }

  return {
    duePaise: spend.totalPaise,
    paidPaise: spend.paidPaise,
    remainingPaise: spend.projectedPaise + spend.arrearsPaise,
    arrearsPaise: spend.arrearsPaise,
    overdueCount,
  };
}
