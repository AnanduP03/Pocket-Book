import {
  addDaysUtc,
  cycleBoundsAt,
  renewalsInRange,
  ruleOf,
  utcStartOfDay,
} from "./billing";
import { paymentCycleDate, type PaymentLike } from "./fixed-spend";
import type { PlainFixedExpense } from "@/db/repositories/fixed";

/** How far back a missed payment is still worth asking about. */
export const MISSED_LOOKBACK_DAYS = 90;
/** Most missed payments listed for one bill (newest first). */
export const MISSED_PER_BILL = 12;

/** A cycle that is over, with no payment recorded and not skipped. */
export type MissedPayment = {
  fixedExpenseId: string;
  name: string;
  /** Start of the cycle, which is also its due date. */
  cycleStart: Date;
  /** The bill's amount today: past amounts aren't stored, so it's a guess
   *  the user can correct. */
  amountPaise: number;
  /** Set when the bill is charged to a card. */
  cardName: string | null;
};

export type MissedCycle = { start: Date; end: Date };

/**
 * Cycles of one bill that are over and not skipped, newest first, before
 * payments are looked at. Bounded by the cycle's END (or a yearly bill would
 * never qualify): it must be on or after the day the bill was added, the day
 * it was last resumed or rescheduled, and the lookback limit. Paused bills
 * have none. A bill that has ended has its last cycle here as well. Pure.
 */
export function lapsedCycles(
  f: PlainFixedExpense,
  today: Date,
  createdDay: Date,
): MissedCycle[] {
  if (!f.isActive) return [];
  const day = utcStartOfDay(today);
  const rule = ruleOf(f);
  const endless = { ...rule, endDate: null };
  const endDay = rule.endDate ? utcStartOfDay(rule.endDate) : null;
  const lower = new Date(
    Math.max(
      createdDay.getTime(),
      f.missedFrom ? utcStartOfDay(new Date(f.missedFrom)).getTime() : 0,
      addDaysUtc(day, -MISSED_LOOKBACK_DAYS).getTime(),
    ),
  );
  // The cycle running on the lower bound started before it.
  const from = cycleBoundsAt(endless, lower)?.start ?? rule.startDate;
  const ended = endDay !== null && day.getTime() > endDay.getTime();
  const out: MissedCycle[] = [];
  for (const start of renewalsInRange(rule, from, day, f.skippedCycles)) {
    const natural = cycleBoundsAt(endless, start)!;
    const end = endDay && natural.end.getTime() > endDay.getTime() ? endDay : natural.end;
    if (end.getTime() < lower.getTime()) continue;
    // Still running: that's "due now", not missed.
    if (!ended && natural.end.getTime() >= day.getTime()) continue;
    out.push({ start, end: natural.end });
  }
  return out.reverse();
}

/**
 * The lapsed cycles nothing was paid for. A payment counts for the cycle its
 * own cycle date falls in, not only on an exact match, so payments recorded
 * before the due date was moved still count. Pure.
 */
export function missedCycles(
  f: PlainFixedExpense,
  payments: readonly PaymentLike[],
  today: Date,
  createdDay: Date,
): MissedCycle[] {
  const paid = payments
    .filter((p) => p.fixedExpenseId === f.id)
    .map((p) => paymentCycleDate(p, f).getTime());
  return lapsedCycles(f, today, createdDay)
    .filter((c) => !paid.some((t) => t >= c.start.getTime() && t <= c.end.getTime()))
    .slice(0, MISSED_PER_BILL);
}
