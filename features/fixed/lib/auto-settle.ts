import {
  cycleBoundsAt,
  deriveStatus,
  isSkippedCycle,
  ruleOf,
  utcStartOfDay,
} from "./billing";
import type { PlainFixedExpense } from "@/db/repositories/fixed";

export type AutoSettleItem = {
  fixedExpenseId: string;
  /** The unpaid cycle's start, which is also its due date. */
  cycleStart: Date;
  amountPaise: number;
};

/**
 * The last cycle of a bill that has just ended, while that cycle would still
 * be running if the bill had no end date. An end date on the final due date
 * otherwise leaves a single day to record the last payment. Null once the
 * cycle's normal length is over, or when the bill had already ended when it
 * was added (`createdDay`), so an old finished EMI records nothing.
 */
function lastCycleStillOpen(
  f: PlainFixedExpense,
  today: Date,
  createdDay: Date,
): Date | null {
  const rule = ruleOf(f);
  if (!rule.endDate) return null;
  const endDay = utcStartOfDay(rule.endDate);
  if (endDay.getTime() < createdDay.getTime()) return null;
  const natural = cycleBoundsAt({ ...rule, endDate: null }, endDay);
  if (!natural || today.getTime() > natural.end.getTime()) return null;
  const paid =
    f.lastPaidDate !== null &&
    utcStartOfDay(new Date(f.lastPaidDate)).getTime() >= natural.start.getTime();
  if (paid || isSkippedCycle(f.skippedCycles, natural.start)) return null;
  return natural.start;
}

/**
 * Auto-debit bills whose current cycle is due (on or before today) and
 * not yet paid or skipped, plus the last cycle of one that just ended. Those are the payments the bank has already
 * taken, so they can be recorded without asking. Pure.
 */
export function autoDebitsToSettle(
  items: readonly PlainFixedExpense[],
  today: Date,
  /** The user's calendar day a bill was added on. */
  createdDayOf: (f: PlainFixedExpense) => Date = (f) =>
    utcStartOfDay(new Date(f.createdAt)),
): AutoSettleItem[] {
  const out: AutoSettleItem[] = [];
  for (const f of items) {
    if (!f.isAutoDebit || !f.isActive) continue;
    const rule = ruleOf(f);
    const status = deriveStatus(
      rule,
      f.lastPaidDate ? new Date(f.lastPaidDate) : null,
      today,
      f.isActive,
      f.skippedCycles ?? null,
    );
    let start: Date | null = null;
    if (status === "overdue") start = cycleBoundsAt(rule, today)?.start ?? null;
    else if (status === "ended") start = lastCycleStillOpen(f, today, createdDayOf(f));
    if (!start) continue;
    const cycleStart = start;
    // The user un-paid this cycle (the debit bounced): leave it due.
    const held = (f.heldCycles ?? []).some(
      (h) => new Date(h).getTime() === cycleStart.getTime(),
    );
    if (held) continue;
    out.push({
      fixedExpenseId: f.id,
      cycleStart,
      amountPaise: f.amountPaise,
    });
  }
  return out;
}
