import { nextRenewalDate, ruleOf, utcStartOfDay, daysBetween } from "@/features/fixed/lib/billing";
import type { PlainFixedExpense } from "@/db/repositories/fixed";

export type UpcomingBill = {
  id: string;
  name: string;
  amountPaise: number;
  /** ISO date (UTC midnight) of the next renewal. */
  dueDate: string;
  daysAway: number;
};

/**
 * The next few renewals of active bills, soonest first. Looks from tomorrow
 * onwards (today's and earlier cycles are the attention list's job) and caps
 * at `horizonDays` so the list stays "coming up", not "everything".
 */
export function upcomingBills(
  items: readonly PlainFixedExpense[],
  today: Date,
  opts: { limit?: number; horizonDays?: number } = {},
): UpcomingBill[] {
  const { limit = 3, horizonDays = 30 } = opts;
  const todayDay = utcStartOfDay(today);
  const tomorrow = new Date(todayDay.getTime() + 86_400_000);
  const out: UpcomingBill[] = [];
  for (const f of items) {
    if (!f.isActive) continue;
    const due = nextRenewalDate(ruleOf(f), tomorrow);
    if (!due) continue;
    const daysAway = daysBetween(todayDay, due);
    if (daysAway < 1 || daysAway > horizonDays) continue;
    out.push({
      id: f.id,
      name: f.name,
      amountPaise: f.amountPaise,
      dueDate: due.toISOString(),
      daysAway,
    });
  }
  out.sort(
    (a, b) => a.daysAway - b.daysAway || a.name.localeCompare(b.name),
  );
  return out.slice(0, limit);
}
