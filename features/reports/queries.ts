import "server-only";
import { listBudgets } from "@/db/repositories/budgets";
import { listCategories } from "@/db/repositories/categories";
import { listIncomeForWindow } from "@/db/repositories/income";
import {
  buildBuckets,
  loadMonths,
  toMonthlyTotals,
  userToday,
} from "@/features/dashboard/server/months";
import { monthWindowUtc, type MonthWindow } from "@/features/savings/lib/month-surplus";
import { requireUser } from "@/lib/auth/server";

/** Most months one report covers (a few hundred rows of aggregates). */
export const REPORT_MAX_MONTHS = 36;

/**
 * Month-by-month figures for a report, from the same buckets as Home and
 * Insights (so a report's totals match the app). `from`/`to` are any days
 * in the first and last month; the range is clamped to REPORT_MAX_MONTHS
 * and to the current month.
 */
export async function fetchReportMonths(from: Date, to: Date) {
  const user = await requireUser();
  const { settings, today } = await userToday(user.id);
  const monthIndex = (d: Date) => d.getUTCFullYear() * 12 + d.getUTCMonth();
  const end = Math.min(monthIndex(to), monthIndex(today));
  const start = Math.max(Math.min(monthIndex(from), end), end - REPORT_MAX_MONTHS + 1);
  const windows: MonthWindow[] = [];
  for (let i = start; i <= end; i++) windows.push(monthWindowUtc(today, i - monthIndex(today)));
  const first = windows[0]!;
  const last = windows[windows.length - 1]!;
  const [data, incomes, categories, budgets] = await Promise.all([
    loadMonths(user.id, settings, today, windows),
    listIncomeForWindow(user.id, first.start, last.nextStart),
    listCategories(user.id),
    listBudgets(user.id),
  ]);
  const buckets = buildBuckets(data);
  const totals = toMonthlyTotals(buckets, incomes);
  return {
    currency: settings.defaultCurrency,
    locale: settings.locale,
    timeZone: settings.timeZone,
    today,
    categories,
    budgets,
    months: buckets.map((b, i) => ({
      label: `${b.label} ${b.year}`,
      year: b.year,
      month: b.month,
      partial: b.year === today.getUTCFullYear() && b.month === today.getUTCMonth(),
      incomePaise: totals[i]!.incomePaise,
      fixedPaise: b.fixedPaise,
      variablePaise: b.variablePaise,
      variableByCategory: Object.fromEntries(b.variableByCategory),
      fixedByCategory: Object.fromEntries(b.fixedByCategory),
    })),
  };
}
