import type { MonthlyTotal } from "../queries";

export type CashFlowMonth = {
  label: string;
  /** Income − Fixed − Variable for the month (negative = overspent). For
   *  the current month this is the figure so far, not the projection. */
  freePaise: number;
  incomePaise: number;
  /** The current, unfinished month. */
  partial: boolean;
};

export type CashFlowModel = {
  months: CashFlowMonth[];
  /** Share of income kept this month if spending holds today's pace
   *  (projected free cash ÷ income). null without income. */
  projectedRate: number | null;
  /** Last full month's share of income kept. null without income. */
  lastMonthRate: number | null;
  /** Mean of the full months' rates (months with income only). */
  averageRate: number | null;
  /** How many full months averageRate covers (for its label). */
  averageMonths: number;
};

/**
 * Savings rate = free cash ÷ income, where free cash = income − fixed −
 * variable (the same Free cash as the Home hero). Fixed commitments
 * include SIPs and other investments set up as bills, so this is the share
 * left *unassigned*, not total wealth growth. null when there's no income
 * (a rate of an empty month means nothing).
 */
export function savingsRate(freePaise: number, incomePaise: number): number | null {
  if (incomePaise <= 0) return null;
  return freePaise / incomePaise;
}

/** Builds the Home cash-flow card from the six-month series (oldest first,
 *  last = current month) and this month's projected free cash. */
export function cashFlowModel(
  totals: MonthlyTotal[],
  projectedFreeCashPaise: number,
): CashFlowModel {
  const months: CashFlowMonth[] = totals.map((t, i) => ({
    label: t.label,
    freePaise: t.freeCashPaise,
    incomePaise: t.incomePaise,
    partial: i === totals.length - 1,
  }));
  const current = totals[totals.length - 1];
  const full = totals.slice(0, -1);
  const last = full[full.length - 1];

  const fullRates = full
    .map((t) => savingsRate(t.freeCashPaise, t.incomePaise))
    .filter((r): r is number => r !== null);

  return {
    months,
    projectedRate: current
      ? savingsRate(projectedFreeCashPaise, current.incomePaise)
      : null,
    lastMonthRate: last ? savingsRate(last.freeCashPaise, last.incomePaise) : null,
    averageRate:
      fullRates.length > 0
        ? fullRates.reduce((s, r) => s + r, 0) / fullRates.length
        : null,
    averageMonths: fullRates.length,
  };
}

/** "18%", "−4%". Whole percent; rates are shown as rough guides. */
export function formatRate(rate: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 0,
    signDisplay: "negative",
  }).format(rate);
}
