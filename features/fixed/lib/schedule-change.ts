/**
 * Reconcile per-cycle state when a fixed expense's schedule rule changes
 * (startDate / interval / endDate). Skipped cycles are stored as cycle-start
 * dates, so a new rule can leave them pointing at days that are no longer
 * renewals (silently un-skipping or, worse, never matching again).
 *
 *  - A skip that is still a renewal under the new rule is kept.
 *  - A current / future skip that no longer aligns is re-mapped to the new
 *    cycle containing that day (the user's intent: "skip that period").
 *  - Past skips that no longer align are dropped (history is carried by
 *    payments, not skips).
 *  - `lastPaidDate` before the new startDate, or after a new endDate, can't
 *    belong to any cycle of the new rule and is cleared / clamped.
 *  - A period already paid under the old rule is held, not paid again.
 */
import { cycleBoundsAt, isPaidThisCycle, utcStartOfDay, type Rule } from "./billing";

export function ruleChanged(a: Rule, b: Rule): boolean {
  const t = (d: Date | null) => (d ? utcStartOfDay(d).getTime() : null);
  return (
    t(a.startDate) !== t(b.startDate) ||
    a.intervalValue !== b.intervalValue ||
    a.intervalUnit !== b.intervalUnit ||
    t(a.endDate) !== t(b.endDate)
  );
}

/** True when the due dates themselves moved (not just the end date). */
export function dueDatesChanged(a: Rule, b: Rule): boolean {
  return ruleChanged({ ...a, endDate: null }, { ...b, endDate: null });
}

export type ScheduleReconcileResult = {
  skippedCycles: Date[];
  lastPaidDate: Date | null;
  /** The new current cycle, when this period was already paid under the old
   *  schedule but the new cycle doesn't see that payment. Auto-settle must
   *  not pay it a second time; it shows as due and the user decides. */
  holdCycle: Date | null;
};

export function reconcileScheduleChange(args: {
  oldRule: Rule;
  newRule: Rule;
  skippedCycles: Date[];
  lastPaidDate: Date | null;
  /** UTC-midnight "today". */
  today: Date;
}): ScheduleReconcileResult {
  const { oldRule, newRule, today } = args;
  const todayDay = utcStartOfDay(today);
  const oldCurrent = cycleBoundsAt(oldRule, todayDay);
  // Skips at or after the current cycle are "live" and worth re-mapping.
  const liveFrom = oldCurrent ? oldCurrent.start : todayDay;

  const seen = new Set<number>();
  const skippedCycles: Date[] = [];
  for (const raw of args.skippedCycles) {
    const s = utcStartOfDay(new Date(raw));
    const bounds = cycleBoundsAt(newRule, s);
    let keep: Date | null = null;
    if (bounds && bounds.start.getTime() === s.getTime()) {
      keep = s;
    } else if (bounds && s.getTime() >= liveFrom.getTime()) {
      keep = bounds.start;
    }
    if (keep && !seen.has(keep.getTime())) {
      seen.add(keep.getTime());
      skippedCycles.push(keep);
    }
  }
  skippedCycles.sort((a, b) => a.getTime() - b.getTime());

  let lastPaidDate = args.lastPaidDate
    ? utcStartOfDay(new Date(args.lastPaidDate))
    : null;
  if (lastPaidDate) {
    const start = utcStartOfDay(newRule.startDate);
    if (lastPaidDate.getTime() < start.getTime()) lastPaidDate = null;
  }
  if (lastPaidDate && newRule.endDate) {
    const end = utcStartOfDay(newRule.endDate);
    if (lastPaidDate.getTime() > end.getTime()) lastPaidDate = end;
  }

  const newCurrent = cycleBoundsAt(newRule, todayDay);
  const holdCycle =
    newCurrent &&
    isPaidThisCycle(oldRule, args.lastPaidDate, todayDay) &&
    !isPaidThisCycle(newRule, lastPaidDate, todayDay)
      ? newCurrent.start
      : null;

  return { skippedCycles, lastPaidDate, holdCycle };
}
