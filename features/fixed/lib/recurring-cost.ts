import { annualOccurrences, ruleOf } from "./billing";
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
 * What active bills cost on average. Paused and ended bills count as 0;
 * a bill that ends within the year still counts a full year (an estimate,
 * labelled "about" in the UI).
 */
export function recurringCost(
  items: Pick<PlainFixedExpense, "startDate" | "intervalValue" | "intervalUnit" | "endDate" | "isActive" | "amountPaise">[],
  today: Date,
): RecurringCost {
  let yearly = 0;
  let activeCount = 0;
  for (const f of items) {
    if (!f.isActive) continue;
    const n = annualOccurrences(ruleOf(f as PlainFixedExpense), today);
    if (n === 0) continue;
    activeCount++;
    yearly += f.amountPaise * n;
  }
  const yearlyPaise = Math.round(yearly);
  return { yearlyPaise, monthlyPaise: Math.round(yearly / 12), activeCount };
}
