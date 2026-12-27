import "server-only";
import { settleDueAutoDebits } from "@/features/fixed/server/auto-settle";
import { loadMissedPayments } from "@/features/fixed/server/missed";
import { upcomingBills, type UpcomingBill } from "./lib/upcoming-bills";
import { listCategories, type PlainCategory } from "@/db/repositories/categories";
import { listFixed, type PlainFixedExpense } from "@/db/repositories/fixed";
import { loadIncomeLedger } from "@/db/repositories/income";
import { incomeForMonth } from "@/features/income/lib/ledger";
import {
  listPaymentsForRange,
  type PlainPayment,
} from "@/db/repositories/payments";
import { activeMonths, computeBreakdown } from "./lib/category-trend";
import {
  buildBuckets,
  loadSixMonths,
  MONTH_LABELS_SHORT,
  type MonthBucket,
  sixMonthWindows,
  toMonthlyTotals,
  userToday,
} from "./server/months";
import {
  listVariable,
  sumVariableInRange,
  type PlainVariable,
} from "@/db/repositories/variable";
import {
  getSavingsBalanceByGoal,
  hasMonthCover,
  hasMonthSurplus,
  sumSavingsInRange,
} from "@/db/repositories/savings";
import {
  type PlainNamedSavingsGoal,
} from "@/db/repositories/settings";
import {
  deriveStatus,
  renewalsInRange,
  ruleOf,
} from "@/features/fixed/lib/billing";
import {
  paidCycleKeys,
} from "@/features/fixed/lib/fixed-spend";
import {
  buildPendingSweep,
  buildShortfallHint,
  daysElapsedIn,
  projectedFreeCash,
  type PendingSweep,
  type ShortfallHint,
} from "@/features/savings/lib/month-surplus";
import { toDateInputValue } from "@/lib/format/date";
import { requireUser } from "@/lib/auth/server";

export type { PendingSweep, ShortfallHint } from "@/features/savings/lib/month-surplus";


export type FixedStatusCounts = {
  paid: number;
  overdue: number;
  upcoming: number;
  inactive: number;
  skipped: number;
};

export type CategoryWithTrend = {
  categoryId: string;
  name: string;
  color: string;
  type: "Fixed" | "Variable";
  paise: number;
  avgPaise: number;
  deltaPaise: number;
  deltaPct: number | null;
};

export type MonthlyBreakdown = {
  label: string;
  year: number;
  month: number;
  trailingCount: number;
  variable: CategoryWithTrend[];
  fixed: CategoryWithTrend[];
};

export type DayVariableItem = {
  id: string;
  amountPaise: number;
  categoryId: string;
  note: string | null;
};

export type DayFixedItem = {
  id: string;
  name: string;
  amountPaise: number;
  categoryId: string;
  kind: "paid" | "scheduled";
};

export type DayDetail = {
  date: string;
  totalPaise: number;
  variableItems: DayVariableItem[];
  fixedItems: DayFixedItem[];
};

export type MonthlyDailySpend = {
  label: string;
  year: number;
  month: number;
  daysInMonth: number;
  totalPaise: number;
  maxDayPaise: number;
  days: DayDetail[];
};

export type MonthlyTotal = {
  label: string;
  year: number;
  month: number;
  incomePaise: number;
  variablePaise: number;
  fixedPaise: number;
  freeCashPaise: number;
};

export type SpendingClimate = "tight" | "brisk" | "steady" | "surplus";

export type DashboardData = {
  currency: string;
  locale: string;
  monthlyIncomePaise: number;
  monthlyFixedPaise: number;
  monthlyVariablePaise: number;
  remainingFixedPaise: number;
  /** Sum of every overdue bill's amount (one per bill, as Bills lists them). */
  overdueFixedPaise: number;
  freeCashPaise: number;
  daysInMonth: number;
  daysElapsed: number;
  todaySpendPaise: number;
  monthlyBreakdowns: MonthlyBreakdown[];
  monthlyTotals: MonthlyTotal[];
  dailySpend: MonthlyDailySpend[];
  statusCounts: FixedStatusCounts;
  categories: PlainCategory[];
  autoDebitNeedsConfirm: PlainFixedExpense[];
  pendingSweep: PendingSweep | null;
  shortfallHint: ShortfallHint | null;
  savingsBalance: number;
  savingsThisMonthDeltaPaise: number;
  savingsGoals: PlainNamedSavingsGoal[];
  /** Serialized as plain entries since Map isn't JSON-serializable. Keyed
   *  by goalId; "" key (empty string) holds unallocated / legacy entries. */
  savingsBalanceByGoal: Record<string, number>;
  /** Single-word ambient indicator computed from current-month spend
   *  vs historical baselines. Surfaced as a pill at the top of the
   *  dashboard so the user can read the temperature of the month at a
   *  glance, without parsing numbers. */
  spendingClimate: SpendingClimate;
};

/** Home screen payload (SSR'd). */
export type HomeSummaryData = Omit<
  DashboardData,
  "monthlyBreakdowns" | "dailySpend" | "monthlyTotals" | "categories"
> & {
  /** Next few renewals of active bills (the "Coming up" list). */
  upcomingBills: UpcomingBill[];
  /** Payments from earlier cycles that were never recorded. */
  missedPayments: { count: number; totalPaise: number };
  /** Auto-debit payments recorded on this load (for a one-off toast). */
  autoSettled: number;
  /** Six months, oldest first; the last one is the current month so far. */
  monthlyTotals: MonthlyTotal[];
  /** This month by category, against a usual month ("Where it went"). */
  breakdown: MonthlyBreakdown;
  /** End-of-month free cash if variable spend keeps today's pace. */
  projectedFreeCashPaise: number;
  /** The latest few spends, newest first ("Recent spending"). */
  recentSpends: PlainVariable[];
  /** The user's day (UTC-midnight encoded), for relative date labels. */
  today: Date;
  /** Just enough of each category to draw the recent spends' icons. */
  recentSpendCategories: Pick<PlainCategory, "id" | "name" | "icon" | "color">[];
};

/** Insights screen payload (SSR'd); charts load the rest via React Query. */
export type InsightsCoreData = Pick<
  DashboardData,
  "currency" | "locale" | "monthlyTotals" | "categories"
>;

/** Cheap slice (aggregations only): per-category breakdowns. */
export type DashboardBreakdownsData = Pick<DashboardData, "monthlyBreakdowns">;

/** Heavy slice (row-level): per-day spend for the heatmap. */
export type DashboardDailyData = Pick<DashboardData, "dailySpend">;

/**
 * Classify the current month's spending temperature.
 *
 *  - tight    : projected end-of-month free cash is negative
 *  - brisk    : on pace to spend ≥ 115% of trailing variable average
 *  - surplus  : projected free cash ≥ 25% of monthly income
 *  - steady   : everything else
 *
 * `null` is returned only when there's no income to anchor to (fresh
 * accounts) so callers can decide how to display it; we collapse to
 * "steady" before returning.
 */
function classifyClimate(args: {
  monthlyIncomePaise: number;
  monthlyVariablePaise: number;
  avgVariablePaise: number;
  daysElapsed: number;
  daysInMonth: number;
  projectedFreeCashPaise: number;
}): SpendingClimate {
  const { monthlyIncomePaise, monthlyVariablePaise, avgVariablePaise, daysElapsed, daysInMonth, projectedFreeCashPaise } = args;
  if (projectedFreeCashPaise < 0) return "tight";
  if (avgVariablePaise > 0 && daysElapsed > 0) {
    const projectedVariable = (monthlyVariablePaise / daysElapsed) * daysInMonth;
    if (projectedVariable >= avgVariablePaise * 1.15) return "brisk";
  }
  if (monthlyIncomePaise > 0 && projectedFreeCashPaise >= monthlyIncomePaise * 0.25) {
    return "surplus";
  }
  return "steady";
}


function buildDailySpend(
  bucket: MonthBucket,
  fixedItems: PlainFixedExpense[],
  variableItems: PlainVariable[],
  payments: PlainPayment[],
  fixedById: Map<string, PlainFixedExpense>,
  paidCycleKeys: Set<string>,
  todayMidnightUtc: Date,
): MonthlyDailySpend {
  const byDate = new Map<string, DayDetail>();
  const ensure = (date: string): DayDetail => {
    let d = byDate.get(date);
    if (!d) {
      d = { date, totalPaise: 0, variableItems: [], fixedItems: [] };
      byDate.set(date, d);
    }
    return d;
  };

  for (const p of payments) {
    const paid = new Date(p.paidDate);
    if (
      paid.getTime() < bucket.start.getTime() ||
      paid.getTime() >= bucket.nextStart.getTime()
    )
      continue;
    const f = fixedById.get(p.fixedExpenseId);
    if (!f) continue;
    const d = ensure(toDateInputValue(paid));
    d.totalPaise += p.amountPaise;
    d.fixedItems.push({
      id: `pay-${p.id}`,
      name: f.name,
      amountPaise: p.amountPaise,
      categoryId: f.categoryId,
      kind: "paid",
    });
  }

  for (const f of fixedItems) {
    if (!f.isActive) continue;
    const renewals = renewalsInRange(
      ruleOf(f),
      bucket.start,
      new Date(bucket.nextStart.getTime() - 86_400_000),
      f.skippedCycles ?? null,
    );
    for (const r of renewals) {
      if (r.getTime() < todayMidnightUtc.getTime()) continue;
      const cycleKey = `${f.id}:${toDateInputValue(r)}`;
      if (paidCycleKeys.has(cycleKey)) continue;
      const date = toDateInputValue(r);
      const d = ensure(date);
      d.totalPaise += f.amountPaise;
      d.fixedItems.push({
        id: `sch-${f.id}-${date}`,
        name: f.name,
        amountPaise: f.amountPaise,
        categoryId: f.categoryId,
        kind: "scheduled",
      });
    }
  }

  for (const v of variableItems) {
    const dt = new Date(v.date);
    if (
      dt.getTime() < bucket.start.getTime() ||
      dt.getTime() >= bucket.nextStart.getTime()
    )
      continue;
    const d = ensure(toDateInputValue(dt));
    d.totalPaise += v.amountPaise;
    d.variableItems.push({
      id: v.id,
      amountPaise: v.amountPaise,
      categoryId: v.categoryId,
      note: v.note,
    });
  }

  let totalPaise = 0;
  let maxDayPaise = 0;
  for (const d of byDate.values()) {
    totalPaise += d.totalPaise;
    if (d.totalPaise > maxDayPaise) maxDayPaise = d.totalPaise;
  }

  const days = Array.from(byDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  return {
    label: bucket.label,
    year: bucket.year,
    month: bucket.month,
    daysInMonth: bucket.daysInMonth,
    totalPaise,
    maxDayPaise,
    days,
  };
}

/**
 * Home screen: this month's figures, fixed status, sweep / cover offers,
 * savings and climate. "Today" and the current month follow the user's
 * time zone (settings.timeZone).
 */
export async function fetchHomeSummary(): Promise<HomeSummaryData> {
  const user = await requireUser();
  const { settings, today } = await userToday(user.id);
  // Settle due auto-debits first so everything below reads them as paid.
  const autoSettled = settings.autoSettleAutoDebits
    ? await settleDueAutoDebits(user.id, today, settings.timeZone)
    : 0;
  const windows = sixMonthWindows(today);
  const first = windows[0]!;
  const current = windows[windows.length - 1]!;
  const previous = windows[windows.length - 2]!;
  const sixMonths = loadSixMonths(user.id, settings, today);

  const [
    data,
    incomes,
    monthSurplusAlreadySwept,
    monthCoverAlreadyRecorded,
    savingsThisMonthDeltaPaise,
    savingsBalanceByGoalMap,
    todaySpendPaise,
    recentSpends,
    categories,
    missed,
  ] = await Promise.all([
    sixMonths,
    // All six months: the cash-flow card shows each month's free cash.
    loadIncomeLedger(user.id, first.start, current.nextStart),
    hasMonthSurplus(user.id, previous),
    hasMonthCover(user.id, current),
    sumSavingsInRange(user.id, current.start, current.nextStart),
    getSavingsBalanceByGoal(user.id),
    sumVariableInRange(user.id, today, today),
    listVariable(user.id, { limit: 5 }),
    listCategories(user.id),
    sixMonths.then((d) => loadMissedPayments(user.id, d.fixedItems, settings.timeZone)),
  ]);

  const savingsBalanceByGoal: Record<string, number> = {};
  let savingsBalance = 0;
  for (const [k, v] of savingsBalanceByGoalMap) {
    savingsBalance += v;
    savingsBalanceByGoal[k ?? ""] = v;
  }

  const buckets = buildBuckets(data);
  const currentBucket = buckets[buckets.length - 1]!;
  const lastBucket = buckets[buckets.length - 2]!;

  const monthlyIncomePaise = incomeForMonth(incomes, current.start);
  const monthlyFixedPaise = currentBucket.fixedPaise;
  const monthlyVariablePaise = currentBucket.variablePaise;
  const freeCashPaise =
    monthlyIncomePaise - monthlyFixedPaise - monthlyVariablePaise;

  const daysInMonth = current.daysInMonth;
  const daysElapsed = daysElapsedIn(current, today);
  const projectedEndOfMonthFreeCashPaise = projectedFreeCash(
    {
      incomePaise: monthlyIncomePaise,
      fixedPaise: monthlyFixedPaise,
      variablePaise: monthlyVariablePaise,
    },
    daysElapsed,
    daysInMonth,
  );

  const statusCounts: FixedStatusCounts = {
    paid: 0,
    overdue: 0,
    upcoming: 0,
    inactive: 0,
    skipped: 0,
  };
  const autoDebitNeedsConfirm: PlainFixedExpense[] = [];
  // What the overdue bills add up to: the same rows the Bills page lists
  // under "Due now", so the two screens agree.
  let overdueFixedPaise = 0;
  for (const f of data.fixedItems) {
    const status = deriveStatus(
      ruleOf(f),
      f.lastPaidDate ? new Date(f.lastPaidDate) : null,
      today,
      f.isActive,
      f.skippedCycles ?? null,
    );
    if (status === "paid") {
      statusCounts.paid++;
    } else if (status === "overdue") {
      statusCounts.overdue++;
      overdueFixedPaise += f.amountPaise;
      if (f.isAutoDebit && f.isActive) autoDebitNeedsConfirm.push(f);
    } else if (status === "upcoming") {
      statusCounts.upcoming++;
    } else if (status === "skipped") {
      statusCounts.skipped++;
    } else {
      statusCounts.inactive++;
    }
  }
  // Unpaid, non-skipped cycles of active bills left this month.
  const remainingFixedPaise = currentBucket.projectedFixedPaise;

  const pendingSweep: PendingSweep | null = buildPendingSweep(
    previous,
    {
      incomePaise: incomeForMonth(incomes, previous.start),
      fixedPaise: lastBucket.fixedPaise,
      variablePaise: lastBucket.variablePaise,
    },
    monthSurplusAlreadySwept,
  );

  const shortfallHint: ShortfallHint | null = buildShortfallHint(
    projectedEndOfMonthFreeCashPaise,
    savingsBalance,
    monthCoverAlreadyRecorded,
  );

  const activeTrailingBuckets = buckets
    .slice(0, -1)
    .filter((b) => b.variablePaise > 0 || b.fixedPaise > 0);
  const avgVariablePaise =
    activeTrailingBuckets.length > 0
      ? Math.round(
          activeTrailingBuckets.reduce((s, b) => s + b.variablePaise, 0) /
            activeTrailingBuckets.length,
        )
      : 0;

  return {
    currency: settings.defaultCurrency,
    locale: settings.locale,
    monthlyIncomePaise,
    monthlyFixedPaise,
    monthlyVariablePaise,
    remainingFixedPaise,
    overdueFixedPaise,
    freeCashPaise,
    daysInMonth,
    daysElapsed,
    todaySpendPaise,
    upcomingBills: upcomingBills(data.fixedItems, today),
    autoSettled,
    missedPayments: {
      count: missed.length,
      totalPaise: missed.reduce((s, m) => s + m.amountPaise, 0),
    },
    monthlyTotals: toMonthlyTotals(buckets, incomes),
    breakdown: monthBreakdown(buckets, buckets.length - 1, categories),
    projectedFreeCashPaise: projectedEndOfMonthFreeCashPaise,
    recentSpends,
    today,
    recentSpendCategories: categories
      .filter((c) => recentSpends.some((s) => s.categoryId === c.id))
      .map(({ id, name, icon, color }) => ({ id, name, icon, color })),
    statusCounts,
    autoDebitNeedsConfirm,
    pendingSweep,
    shortfallHint,
    savingsBalance,
    savingsThisMonthDeltaPaise,
    savingsGoals: settings.savingsGoals,
    savingsBalanceByGoal,
    spendingClimate: classifyClimate({
      monthlyIncomePaise,
      monthlyVariablePaise,
      avgVariablePaise,
      daysElapsed,
      daysInMonth,
      projectedFreeCashPaise: projectedEndOfMonthFreeCashPaise,
    }),
  };
}


/** Insights screen: six-month totals + categories (one income query). */
export async function fetchInsightsCore(): Promise<InsightsCoreData> {
  const user = await requireUser();
  const { settings, today } = await userToday(user.id);
  const windows = sixMonthWindows(today);
  const first = windows[0]!;
  const last = windows[windows.length - 1]!;
  const [data, incomes, categories] = await Promise.all([
    loadSixMonths(user.id, settings, today),
    loadIncomeLedger(user.id, first.start, last.nextStart),
    listCategories(user.id),
  ]);
  const monthlyTotals = toMonthlyTotals(buildBuckets(data), incomes);
  return {
    currency: settings.defaultCurrency,
    locale: settings.locale,
    monthlyTotals,
    categories,
  };
}

/** One month by category, against the months before it. */
function monthBreakdown(
  buckets: MonthBucket[],
  index: number,
  categories: PlainCategory[],
): MonthlyBreakdown {
  const bucket = buckets[index]!;
  const categoryById = new Map(categories.map((c) => [c.id, c] as const));
  // Only months with any activity form "usual": empty months from before
  // the account had data would drag every average down.
  const trailing = activeMonths(buckets.slice(0, index));
  return {
    label: bucket.label,
    year: bucket.year,
    month: bucket.month,
    trailingCount: trailing.length,
    variable: computeBreakdown(
      bucket.variableByCategory,
      trailing.map((b) => b.variableByCategory),
      categoryById,
      "Variable",
    ),
    fixed: computeBreakdown(
      bucket.fixedByCategory,
      trailing.map((b) => b.fixedByCategory),
      categoryById,
      "Fixed",
    ),
  };
}

/** Per-category breakdowns. Aggregation-only: no expense rows are loaded. */
export async function fetchDashboardBreakdowns(): Promise<DashboardBreakdownsData> {
  const user = await requireUser();
  const { settings, today } = await userToday(user.id);
  const [data, categories] = await Promise.all([
    loadSixMonths(user.id, settings, today),
    listCategories(user.id),
  ]);

  const buckets = buildBuckets(data);
  return { monthlyBreakdowns: buckets.map((_, i) => monthBreakdown(buckets, i, categories)) };
}

/** Max variable rows the heatmap loads (row-level: it shows notes). */
const DAILY_ROW_CAP = 10_000;

/** Per-day detail for the heatmap. Needs row-level expenses (notes). */
export async function fetchDashboardDaily(): Promise<DashboardDailyData> {
  const user = await requireUser();
  const { today } = await userToday(user.id);
  const windows = sixMonthWindows(today);
  const first = windows[0]!;
  const last = windows[windows.length - 1]!;

  const fixedItemsPromise = listFixed(user.id);
  const paymentsPromise = fixedItemsPromise.then((items) =>
    listPaymentsForRange(
      user.id,
      items.map((f) => f.id),
      first.start,
      last.nextStart,
    ),
  );

  const [fixedItems, variableItems, payments] = await Promise.all([
    fixedItemsPromise,
    listVariable(user.id, {
      start: first.start,
      end: last.lastDay,
      limit: DAILY_ROW_CAP,
    }),
    paymentsPromise,
  ]);

  const fixedById = new Map(fixedItems.map((f) => [f.id, f] as const));
  const paidKeys = paidCycleKeys(payments, fixedById);

  const dailySpend = windows.map((w) =>
    buildDailySpend(
      {
        label: MONTH_LABELS_SHORT[w.start.getUTCMonth()] ?? "",
        year: w.start.getUTCFullYear(),
        month: w.start.getUTCMonth(),
        start: w.start,
        nextStart: w.nextStart,
        daysInMonth: w.daysInMonth,
        fixedPaise: 0,
        projectedFixedPaise: 0,
        variablePaise: 0,
        variableByCategory: new Map(),
        fixedByCategory: new Map(),
      },
      fixedItems,
      variableItems,
      payments,
      fixedById,
      paidKeys,
      today,
    ),
  );

  return { dailySpend };
}
