import { cycleBoundsAt, deriveStatus, ruleOf } from "./billing";
import type { PlainFixedExpense } from "@/db/repositories/fixed";

export type AutoSettleItem = {
  fixedExpenseId: string;
  /** The unpaid cycle's start, which is also its due date. */
  cycleStart: Date;
  amountPaise: number;
};

/**
 * Auto-debit bills whose current cycle is due (on or before today) and
 * not yet paid or skipped. Those are the payments the bank has already
 * taken, so they can be recorded without asking. Pure.
 */
export function autoDebitsToSettle(
  items: readonly PlainFixedExpense[],
  today: Date,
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
    if (status !== "overdue") continue;
    const bounds = cycleBoundsAt(rule, today);
    if (!bounds) continue;
    // The user un-paid this cycle (the debit bounced): leave it due.
    const held = (f.heldCycles ?? []).some(
      (h) => new Date(h).getTime() === bounds.start.getTime(),
    );
    if (held) continue;
    out.push({
      fixedExpenseId: f.id,
      cycleStart: bounds.start,
      amountPaise: f.amountPaise,
    });
  }
  return out;
}
