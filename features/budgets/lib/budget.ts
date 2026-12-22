/**
 * Budget maths. Pure: callers pass spend totals that come from the same
 * month buckets as Home (variable spend by category), so a budget's
 * "spent" always equals what Insights shows for that category.
 *
 * Budgets are an append-only history per category: an edit adds an entry
 * effective from a month, so past months keep the budget they had.
 */

export type BudgetPeriod = "month" | "year";

export type BudgetEntry = {
  /** First day of the month it applies from (UTC midnight). */
  effectiveFrom: Date;
  /** 0 means "no budget from here on" (a removal keeps history). */
  amountPaise: number;
  period: BudgetPeriod;
  /** Monthly only: last month's unspent (or overspent) amount carries in. */
  rollover: boolean;
};

export type BudgetState = "under" | "watch" | "over";

export type BudgetStatus = {
  period: BudgetPeriod;
  /** Budget for the period, before any carry. */
  budgetPaise: number;
  /** Carried in from last month (± ; 0 unless rollover). */
  carryPaise: number;
  /** What's planned for the period: budget + carry (never below 0). */
  plannedPaise: number;
  spentPaise: number;
  /** planned − spent; negative when over. */
  remainingPaise: number;
  /** spent ÷ planned (0..∞); null when nothing is planned. */
  usedRatio: number | null;
  /** Share of the period gone by (0..1), for "on pace" comparisons. */
  elapsedRatio: number;
  state: BudgetState;
};

const utcMonthStart = (d: Date) =>
  Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);

/** The entry in force for the month containing `monthStart`, or null.
 *  An entry with amount 0 (a removal) also yields null. */
export function budgetFor(
  history: BudgetEntry[],
  monthStart: Date,
): BudgetEntry | null {
  const t = utcMonthStart(monthStart);
  let best: BudgetEntry | null = null;
  for (const e of history) {
    const from = utcMonthStart(e.effectiveFrom);
    if (from > t) continue;
    if (!best || from >= utcMonthStart(best.effectiveFrom)) best = e;
  }
  return best && best.amountPaise > 0 ? best : null;
}

/**
 * "watch" when spending is ahead of the calendar by a clear margin (more
 * than 10 points of the budget ahead of the share of the period elapsed)
 * or within 10 % of the limit; "over" once spent exceeds planned. A calm
 * scale: nothing turns red until the money is actually gone.
 */
export function budgetState(
  spent: number,
  planned: number,
  elapsedRatio: number,
): BudgetState {
  if (planned <= 0) return spent > 0 ? "over" : "under";
  const used = spent / planned;
  if (used > 1) return "over";
  if (used >= 0.9 || used - elapsedRatio > 0.1) return "watch";
  return "under";
}

export function monthlyBudgetStatus(args: {
  entry: BudgetEntry;
  spentPaise: number;
  /** Last month's entry and spend, for rollover (omit if none). */
  previous?: { entry: BudgetEntry | null; spentPaise: number } | undefined;
  daysElapsed: number;
  daysInMonth: number;
}): BudgetStatus {
  const { entry, spentPaise, previous } = args;
  // One month of carry, not compounding: a bad March doesn't haunt June.
  const carry =
    entry.rollover && previous?.entry && previous.entry.period === "month"
      ? previous.entry.amountPaise - previous.spentPaise
      : 0;
  const planned = Math.max(0, entry.amountPaise + carry);
  const elapsedRatio = Math.min(1, Math.max(0, args.daysElapsed / args.daysInMonth));
  return {
    period: "month",
    budgetPaise: entry.amountPaise,
    carryPaise: carry,
    plannedPaise: planned,
    spentPaise,
    remainingPaise: planned - spentPaise,
    usedRatio: planned > 0 ? spentPaise / planned : null,
    elapsedRatio,
    state: budgetState(spentPaise, planned, elapsedRatio),
  };
}

export function yearlyBudgetStatus(args: {
  entry: BudgetEntry;
  /** Spend from 1 Jan (or the budget's start, if later) to today. */
  spentPaise: number;
  dayOfYear: number;
  daysInYear: number;
}): BudgetStatus {
  const planned = args.entry.amountPaise;
  const elapsedRatio = Math.min(1, Math.max(0, args.dayOfYear / args.daysInYear));
  return {
    period: "year",
    budgetPaise: planned,
    carryPaise: 0,
    plannedPaise: planned,
    spentPaise: args.spentPaise,
    remainingPaise: planned - args.spentPaise,
    usedRatio: planned > 0 ? args.spentPaise / planned : null,
    elapsedRatio,
    state: budgetState(args.spentPaise, planned, elapsedRatio),
  };
}

/** Past months against the budget each had (history view). Months with
 *  no budget in force are skipped. */
export function budgetHistory(
  history: BudgetEntry[],
  months: { label: string; start: Date; spentPaise: number }[],
): { label: string; budgetPaise: number; spentPaise: number; over: boolean }[] {
  const out = [];
  for (const m of months) {
    const e = budgetFor(history, m.start);
    if (!e || e.period !== "month") continue;
    out.push({
      label: m.label,
      budgetPaise: e.amountPaise,
      spentPaise: m.spentPaise,
      over: m.spentPaise > e.amountPaise,
    });
  }
  return out;
}
