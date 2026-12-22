/**
 * Fixed spend for a calendar month, history-preserving:
 *
 *  - Paid cycles count their *actual* ExpensePayment amount in the month of
 *    the cycle they settle (`cycleStart`; legacy rows fall back to the paid
 *    date), or, when paid in a later month, the month it was paid. A late
 *    bill is carried by the current month as arrears until paid, so the
 *    payment must land there too: otherwise paying it moved the money out
 *    of this month and back into a closed one. Pausing, repricing or
 *    rescheduling an expense later never rewrites past months.
 *  - Unpaid cycles are *projected* at the current price only for the
 *    current and future months, and only for active expenses.
 *  - Arrears: an active bill whose current cycle began in an earlier month
 *    and is still overdue (deriveStatus) is owed *now*, so the current
 *    month carries it. Without this a late quarterly bill was counted in
 *    no month at all and Free cash overstated what was left.
 *
 * Month window is half-open: [monthStart, nextMonthStart).
 */
import {
  cycleBoundsAt,
  deriveStatus,
  renewalsInRange,
  utcStartOfDay,
  type Rule,
} from "./billing";

export type FixedLike = {
  id: string;
  categoryId: string;
  amountPaise: number;
  isActive: boolean;
  startDate: Date;
  intervalValue: number;
  intervalUnit: Rule["intervalUnit"];
  endDate: Date | null;
  skippedCycles?: Date[] | null;
  /** Needed for arrears (overdue status); omit and none are counted. */
  lastPaidDate?: Date | string | null;
};

export type PaymentLike = {
  fixedExpenseId: string;
  amountPaise: number;
  paidDate: Date;
  cycleStart?: Date | null;
};

const DAY_MS = 86_400_000;

function ruleFor(f: FixedLike): Rule {
  return {
    startDate: new Date(f.startDate),
    intervalValue: f.intervalValue,
    intervalUnit: f.intervalUnit,
    endDate: f.endDate ? new Date(f.endDate) : null,
  };
}

/**
 * Start of the cycle a payment settles — the day its spend belongs to.
 * Uses the stored `cycleStart`; legacy rows derive it from the paid date
 * under the expense's current rule, falling back to the paid date itself.
 */
export function paymentCycleDate(
  p: PaymentLike,
  fixed: FixedLike | undefined,
): Date {
  if (p.cycleStart) return utcStartOfDay(new Date(p.cycleStart));
  const paid = new Date(p.paidDate);
  const bounds = fixed ? cycleBoundsAt(ruleFor(fixed), paid) : null;
  return bounds ? bounds.start : utcStartOfDay(paid);
}

/** The day a payment's spend counts on: its cycle, or the paid day if later. */
export function paymentSpendDate(p: PaymentLike, fixed: FixedLike | undefined): Date {
  const cycle = paymentCycleDate(p, fixed);
  const paid = utcStartOfDay(new Date(p.paidDate));
  return paid.getTime() > cycle.getTime() ? paid : cycle;
}

/** Stable `fixedId:YYYY-MM-DD` key of the cycle a payment settles. */
export function paymentCycleKey(
  p: PaymentLike,
  fixed: FixedLike | undefined,
): string {
  return `${p.fixedExpenseId}:${paymentCycleDate(p, fixed).toISOString().slice(0, 10)}`;
}

export function paidCycleKeys(
  payments: PaymentLike[],
  fixedById: Map<string, FixedLike>,
): Set<string> {
  const out = new Set<string>();
  for (const p of payments) {
    out.add(paymentCycleKey(p, fixedById.get(p.fixedExpenseId)));
  }
  return out;
}

export type FixedMonthSpend = {
  totalPaise: number;
  /** Actual payments attributed to this month. */
  paidPaise: number;
  /** Unpaid, non-skipped cycles of active expenses (current/future only). */
  projectedPaise: number;
  /** Current month only: overdue cycles that began in an earlier month. */
  arrearsPaise: number;
  byCategory: Map<string, number>;
};

export function fixedSpendForMonth(args: {
  monthStart: Date;
  nextMonthStart: Date;
  /** UTC-midnight "today" in the user's zone. */
  today: Date;
  fixedItems: FixedLike[];
  /** Payments whose cycle falls in this month or that were paid in it
   *  (`listPaymentsAttributedToRange`); extra rows are ignored. */
  payments: PaymentLike[];
  /** Optional precomputed `paidCycleKeys(payments, fixedById)`. */
  paidKeys?: Set<string>;
}): FixedMonthSpend {
  const { monthStart, nextMonthStart, fixedItems, payments } = args;
  const start = monthStart.getTime();
  const end = nextMonthStart.getTime();
  const fixedById = new Map(fixedItems.map((f) => [f.id, f] as const));
  const byCategory = new Map<string, number>();
  const add = (cat: string, paise: number) =>
    byCategory.set(cat, (byCategory.get(cat) ?? 0) + paise);

  let paidPaise = 0;
  for (const p of payments) {
    const f = fixedById.get(p.fixedExpenseId);
    if (!f) continue;
    const t = paymentSpendDate(p, f).getTime();
    if (t < start || t >= end) continue;
    paidPaise += p.amountPaise;
    add(f.categoryId, p.amountPaise);
  }

  let projectedPaise = 0;
  const today = utcStartOfDay(args.today);
  // Past months are history: only actual payments count.
  if (end > today.getTime()) {
    const paidKeys = args.paidKeys ?? paidCycleKeys(payments, fixedById);
    const lastDay = new Date(end - DAY_MS);
    for (const f of fixedItems) {
      if (!f.isActive) continue;
      const renewals = renewalsInRange(
        ruleFor(f),
        monthStart,
        lastDay,
        f.skippedCycles ?? null,
      );
      for (const r of renewals) {
        const key = `${f.id}:${r.toISOString().slice(0, 10)}`;
        if (paidKeys.has(key)) continue;
        projectedPaise += f.amountPaise;
        add(f.categoryId, f.amountPaise);
      }
    }
  }

  let arrearsPaise = 0;
  // Arrears belong to the month that contains today, and only to it.
  if (start <= today.getTime() && today.getTime() < end) {
    for (const f of fixedItems) {
      if (!f.isActive || f.lastPaidDate === undefined) continue;
      const rule = ruleFor(f);
      const status = deriveStatus(
        rule,
        f.lastPaidDate ? new Date(f.lastPaidDate) : null,
        today,
        f.isActive,
        f.skippedCycles ?? null,
      );
      if (status !== "overdue") continue;
      const cycle = cycleBoundsAt(rule, today);
      if (!cycle || cycle.start.getTime() >= start) continue;
      arrearsPaise += f.amountPaise;
      add(f.categoryId, f.amountPaise);
    }
  }

  return {
    totalPaise: paidPaise + projectedPaise + arrearsPaise,
    paidPaise,
    projectedPaise,
    arrearsPaise,
    byCategory,
  };
}
