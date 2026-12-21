import "server-only";
import { settleDueAutoDebits } from "@/features/fixed/server/auto-settle";
import { upcomingBills, type UpcomingBill } from "./lib/upcoming-bills";
import { listCategories, type PlainCategory } from "@/db/repositories/categories";
import { listFixed, type PlainFixedExpense } from "@/db/repositories/fixed";
import { listIncomeForWindow } from "@/db/repositories/income";
import {
  listPaymentsAttributedToRange,
  listPaymentsForRange,
  type PlainPayment,
} from "@/db/repositories/payments";
import {
  listVariable,
  sumVariableInRange,
  variableTotalsByMonthCategory,
  type PlainVariable,
  type VariableMonthCategoryTotal,
} from "@/db/repositories/variable";
import {
  getSavingsBalance,
  getSavingsBalanceByGoal,
  hasMonthCover,
  hasMonthSurplus,
  sumSavingsInRange,
} from "@/db/repositories/savings";
import {
  getSettings,
  type PlainNamedSavingsGoal,
  type PlainSettings,
} from "@/db/repositories/settings";
import {
  deriveStatus,
  renewalsInRange,
  ruleOf,
} from "@/features/fixed/lib/billing";
import {
  fixedSpendForMonth,
  paidCycleKeys,
} from "@/features/fixed/lib/fixed-spend";
import {
  buildPendingSweep,
  buildShortfallHint,
  daysElapsedIn,
  incomeAsOf,
  monthWindowUtc,
  projectedFreeCash,
  type MonthWindow,
  type PendingSweep,
  type ShortfallHint,
} from "@/features/savings/lib/month-surplus";
import { todayInTimeZone, toDateInputValue } from "@/lib/format/date";
import { requireUser } from "@/lib/auth/server";

export type { PendingSweep, ShortfallHint } from "@/features/savings/lib/month-surplus";

const MONTH_LABELS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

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
  /** Auto-debit payments recorded on this load (for a one-off toast). */
  autoSettled: number;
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

type MonthBucket = {
  label: string;
  year: number;
  month: number;
  start: Date;
  /** Exclusive. */
  nextStart: Date;
  daysInMonth: number;
  fixedPaise: number;
  /** Unpaid fixed cycles still to come (current/future months only). */
  projectedFixedPaise: number;
  variablePaise: number;
  variableByCategory: Map<string, number>;
  fixedByCategory: Map<string, number>;
};

/** Six calendar months ending with the user's current month. */
function sixMonthWindows(today: Date): MonthWindow[] {
  const out: MonthWindow[] = [];
  for (let i = 5; i >= 0; i--) out.push(monthWindowUtc(today, -i));
  return out;
}

type WindowData = {
  settings: PlainSettings;
  today: Date;
  windows: MonthWindow[];
  fixedItems: PlainFixedExpense[];
  payments: PlainPayment[];
  variableRows: VariableMonthCategoryTotal[];
};

async function userToday(userId: string): Promise<{
  settings: PlainSettings;
  today: Date;
}> {
  const settings = await getSettings(userId);
  return { settings, today: todayInTimeZone(settings.timeZone) };
}

/** Everything the six-month buckets need, in one parallel batch. */
async function loadSixMonths(
  userId: string,
  settings: PlainSettings,
  today: Date,
): Promise<WindowData> {
  const windows = sixMonthWindows(today);
  const first = windows[0]!;
  const last = windows[windows.length - 1]!;
  const [fixedItems, payments, variableRows] = await Promise.all([
    listFixed(userId),
    listPaymentsAttributedToRange(userId, first.start, last.nextStart),
    variableTotalsByMonthCategory(userId, first.start, last.lastDay),
  ]);
  return { settings, today, windows, fixedItems, payments, variableRows };
}

/**
 * Fill buckets: fixed spend uses actual payments for past cycles and
 * projects only unpaid current/future cycles (features/fixed/lib/fixed-spend).
 */
function buildBuckets(data: WindowData): MonthBucket[] {
  const fixedById = new Map(data.fixedItems.map((f) => [f.id, f] as const));
  const paidKeys = paidCycleKeys(data.payments, fixedById);
  return data.windows.map((w) => {
    const fixed = fixedSpendForMonth({
      monthStart: w.start,
      nextMonthStart: w.nextStart,
      today: data.today,
      fixedItems: data.fixedItems,
      payments: data.payments,
      paidKeys,
    });
    const b: MonthBucket = {
      label: MONTH_LABELS_SHORT[w.start.getUTCMonth()] ?? "",
      year: w.start.getUTCFullYear(),
      month: w.start.getUTCMonth(),
      start: w.start,
      nextStart: w.nextStart,
      daysInMonth: w.daysInMonth,
      fixedPaise: fixed.totalPaise,
      projectedFixedPaise: fixed.projectedPaise,
      variablePaise: 0,
      variableByCategory: new Map(),
      fixedByCategory: fixed.byCategory,
    };
    for (const r of data.variableRows) {
      if (r.year !== b.year || r.month !== b.month) continue;
      b.variablePaise += r.totalPaise;
      b.variableByCategory.set(
        r.categoryId,
        (b.variableByCategory.get(r.categoryId) ?? 0) + r.totalPaise,
      );
    }
    return b;
  });
}

function computeBreakdown(
  current: Map<string, number>,
  trailing: Map<string, number>[],
  categoryById: Map<string, PlainCategory>,
  type: "Fixed" | "Variable",
): CategoryWithTrend[] {
  const out: CategoryWithTrend[] = [];
  const ids = new Set<string>(current.keys());
  for (const m of trailing) for (const id of m.keys()) ids.add(id);

  for (const id of ids) {
    const cat = categoryById.get(id);
    if (!cat || cat.type !== type) continue;
    const paise = current.get(id) ?? 0;
    if (paise === 0) continue;
    const sumTrailing = trailing.reduce((s, m) => s + (m.get(id) ?? 0), 0);
    const avg = trailing.length > 0 ? Math.round(sumTrailing / trailing.length) : 0;
    const delta = paise - avg;
    const deltaPct = avg > 0 ? Math.round(((delta / avg) * 100) * 10) / 10 : null;
    out.push({
      categoryId: id,
      name: cat.name,
      color: cat.color,
      type: cat.type,
      paise,
      avgPaise: avg,
      deltaPaise: delta,
      deltaPct,
    });
  }

  out.sort((a, b) => b.paise - a.paise);
  return out;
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
    ? await settleDueAutoDebits(user.id, today)
    : 0;
  const windows = sixMonthWindows(today);
  const current = windows[windows.length - 1]!;
  const previous = windows[windows.length - 2]!;

  const [
    data,
    incomes,
    savingsBalance,
    monthSurplusAlreadySwept,
    monthCoverAlreadyRecorded,
    savingsThisMonthDeltaPaise,
    savingsBalanceByGoalMap,
    todaySpendPaise,
  ] = await Promise.all([
    loadSixMonths(user.id, settings, today),
    // Only current + previous month income are needed here.
    listIncomeForWindow(user.id, previous.start, current.nextStart),
    getSavingsBalance(user.id),
    hasMonthSurplus(user.id, previous),
    hasMonthCover(user.id, current),
    sumSavingsInRange(user.id, current.start, current.nextStart),
    getSavingsBalanceByGoal(user.id),
    sumVariableInRange(user.id, today, today),
  ]);

  const savingsBalanceByGoal: Record<string, number> = {};
  for (const [k, v] of savingsBalanceByGoalMap) {
    savingsBalanceByGoal[k ?? ""] = v;
  }

  const buckets = buildBuckets(data);
  const currentBucket = buckets[buckets.length - 1]!;
  const lastBucket = buckets[buckets.length - 2]!;

  const monthlyIncomePaise = incomeAsOf(incomes, current.nextStart);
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
      incomePaise: incomeAsOf(incomes, previous.nextStart),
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
    freeCashPaise,
    daysInMonth,
    daysElapsed,
    todaySpendPaise,
    upcomingBills: upcomingBills(data.fixedItems, today),
    autoSettled,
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
    listIncomeForWindow(user.id, first.start, last.nextStart),
    listCategories(user.id),
  ]);
  const buckets = buildBuckets(data);
  const monthlyTotals: MonthlyTotal[] = buckets.map((b) => {
    const incomePaise = incomeAsOf(incomes, b.nextStart);
    return {
      label: b.label,
      year: b.year,
      month: b.month,
      incomePaise,
      variablePaise: b.variablePaise,
      fixedPaise: b.fixedPaise,
      freeCashPaise: incomePaise - b.fixedPaise - b.variablePaise,
    };
  });
  return {
    currency: settings.defaultCurrency,
    locale: settings.locale,
    monthlyTotals,
    categories,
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

  const categoryById = new Map(categories.map((c) => [c.id, c] as const));
  const buckets = buildBuckets(data);

  const monthlyBreakdowns: MonthlyBreakdown[] = buckets.map((bucket, i) => {
    const trailing = buckets.slice(0, i);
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
  });

  return { monthlyBreakdowns };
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
