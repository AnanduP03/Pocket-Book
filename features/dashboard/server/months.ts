import { incomeForMonth, type IncomeLedger } from "@/features/income/lib/ledger";
import "server-only";
import { cache } from "react";
import { listFixedShared, type PlainFixedExpense } from "@/db/repositories/fixed";
import {
  listPaymentsAttributedToRange,
  type PlainPayment,
} from "@/db/repositories/payments";
import { getSettings, type PlainSettings } from "@/db/repositories/settings";
import {
  variableTotalsByMonthCategory,
  type VariableMonthCategoryTotal,
} from "@/db/repositories/variable";
import { fixedSpendForMonth, paidCycleKeys } from "@/features/fixed/lib/fixed-spend";
import {
  monthWindowUtc,
  type MonthWindow,
} from "@/features/savings/lib/month-surplus";
import { MONTH_LABELS_SHORT, todayInTimeZone } from "@/lib/format/date";
import type { MonthlyTotal } from "../queries";

export { MONTH_LABELS_SHORT };

/**
 * The month buckets every money screen is built from (Home, Insights,
 * reports): fixed spend from the billing engine, variable spend by
 * category. One loader, so their numbers always agree.
 */

export type MonthBucket = {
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
export function sixMonthWindows(today: Date): MonthWindow[] {
  const out: MonthWindow[] = [];
  for (let i = 5; i >= 0; i--) out.push(monthWindowUtc(today, -i));
  return out;
}

export type WindowData = {
  settings: PlainSettings;
  today: Date;
  windows: MonthWindow[];
  fixedItems: PlainFixedExpense[];
  payments: PlainPayment[];
  variableRows: VariableMonthCategoryTotal[];
};

export async function userToday(userId: string): Promise<{
  settings: PlainSettings;
  today: Date;
}> {
  const settings = await getSettings(userId);
  return { settings, today: todayInTimeZone(settings.timeZone) };
}

/** Everything the six-month buckets need, in one parallel batch.
 *  Memoised per request: Insights renders the charts' core and the
 *  observations list from the same six months. */
export function loadSixMonths(
  userId: string,
  settings: PlainSettings,
  today: Date,
): Promise<WindowData> {
  return sixMonthsCached(userId, settings, today.getTime());
}

const sixMonthsCached = cache(
  (userId: string, settings: PlainSettings, todayMs: number) =>
    loadMonths(userId, settings, new Date(todayMs), sixMonthWindows(new Date(todayMs))),
);

/** Same as loadSixMonths for any run of consecutive month windows. */
export async function loadMonths(
  userId: string,
  settings: PlainSettings,
  today: Date,
  windows: MonthWindow[],
): Promise<WindowData> {
  const first = windows[0]!;
  const last = windows[windows.length - 1]!;
  const [fixedItems, payments, variableRows] = await Promise.all([
    listFixedShared(userId),
    listPaymentsAttributedToRange(userId, first.start, last.nextStart),
    variableTotalsByMonthCategory(userId, first.start, last.lastDay),
  ]);
  return { settings, today, windows, fixedItems, payments, variableRows };
}

/**
 * Fill buckets: fixed spend uses actual payments for past cycles and
 * projects only unpaid current/future cycles (features/fixed/lib/fixed-spend).
 */
export function buildBuckets(data: WindowData): MonthBucket[] {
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

/** Per-month Income / Fixed / Variable / Free, the figures Home and
 *  Insights both chart. Income per features/income/lib/ledger.ts. */
export function toMonthlyTotals(
  buckets: ReturnType<typeof buildBuckets>,
  incomes: IncomeLedger,
): MonthlyTotal[] {
  return buckets.map((b) => {
    const incomePaise = incomeForMonth(incomes, new Date(b.nextStart.getTime() - 1));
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
}
