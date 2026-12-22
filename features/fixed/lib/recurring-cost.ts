import { annualOccurrences, renewalsInRange, ruleOf, utcStartOfDay } from "./billing";
import type { PlainFixedExpense } from "@/db/repositories/fixed";

export type RecurringCost = {
  /** Expected spend over a year at today's amounts and schedules. */
  yearlyPaise: number;
  /** yearlyPaise / 12: a smoothed monthly figure (a yearly ₹12,000 bill
   *  counts as ₹1,000 a month, unlike "due this month"). */
  monthlyPaise: number;
  activeCount: number;
};

/**
 * What active bills cost over the next year. Paused and ended bills count
 * as 0; a bill that ends within the year counts only the payments left
 * before its end date (an EMI ending next week adds one or two, not twelve).
 */
export function recurringCost(
  items: Pick<PlainFixedExpense, "startDate" | "intervalValue" | "intervalUnit" | "endDate" | "isActive" | "amountPaise">[],
  today: Date,
): RecurringCost {
  let yearly = 0;
  let activeCount = 0;
  for (const f of items) {
    if (!f.isActive) continue;
    const rule = ruleOf(f as PlainFixedExpense);
    const n = annualOccurrences(rule, today);
    if (n === 0) continue;
    activeCount++;
    const yearOut = new Date(Date.UTC(today.getUTCFullYear() + 1, today.getUTCMonth(), today.getUTCDate() - 1));
    const end = f.endDate ? utcStartOfDay(new Date(f.endDate)) : null;
    yearly += f.amountPaise * (end && end.getTime() < yearOut.getTime() ? renewalsInRange(rule, today, end).length : n);
  }
  const yearlyPaise = Math.round(yearly);
  return { yearlyPaise, monthlyPaise: Math.round(yearly / 12), activeCount };
}
