import "server-only";
import { fetchBudgets } from "@/features/budgets/queries";
import { listCategories } from "@/db/repositories/categories";
import { listIncomeForWindow } from "@/db/repositories/income";
import { listSavings } from "@/db/repositories/savings";
import { listVariable, variableTotalsByMonthCategory } from "@/db/repositories/variable";
import { daysElapsedIn } from "@/features/savings/lib/month-surplus";
import { requireUser } from "@/lib/auth/server";
import { formatCurrency } from "@/lib/format/money";
import { generateInsights, type InsightsResult } from "./lib/insights";
import { savingsBalanceByMonth, yearOverYear, type SavingsPoint } from "./lib/long-view";
import {
  buildBuckets,
  loadSixMonths,
  sixMonthWindows,
  toMonthlyTotals,
  userToday,
} from "./server/months";

/** Spend rows the insights engine reads (six months; plenty for one user). */
const INSIGHT_ROW_CAP = 5_000;

/**
 * Rule-based insights (features/dashboard/lib/insights.ts) over the same
 * six-month buckets Home and the charts use, so their numbers agree.
 */
/** Pass `userId` only from trusted server code (the push job); pages omit it. */
export async function fetchInsights(userId?: string): Promise<{
  currency: string;
  locale: string;
  result: InsightsResult;
}> {
  const user = { id: userId ?? (await requireUser()).id };
  const { settings, today } = await userToday(user.id);
  const windows = sixMonthWindows(today);
  const first = windows[0]!;
  const current = windows[windows.length - 1]!;
  const [data, incomes, categories, spends, budgets] = await Promise.all([
    loadSixMonths(user.id, settings, today),
    listIncomeForWindow(user.id, first.start, current.nextStart),
    listCategories(user.id),
    listVariable(user.id, {
      start: first.start,
      end: current.lastDay,
      limit: INSIGHT_ROW_CAP,
    }),
    fetchBudgets(user.id),
  ]);
  const buckets = buildBuckets(data);
  const totals = toMonthlyTotals(buckets, incomes);
  const names = new Map(categories.map((c) => [c.id, c.name] as const));
  const money = (p: number) =>
    formatCurrency(p, settings.defaultCurrency, settings.locale);

  const result = generateInsights({
    months: buckets.map((b, i) => ({
      label: `${b.label} ${String(b.year).slice(-2)}`,
      incomePaise: totals[i]!.incomePaise,
      fixedPaise: b.fixedPaise,
      variablePaise: b.variablePaise,
      variableByCategory: Object.fromEntries(b.variableByCategory),
    })),
    daysElapsed: daysElapsedIn(current, today),
    daysInMonth: current.daysInMonth,
    spends: spends.map((s) => ({
      id: s.id,
      date: new Date(s.date),
      amountPaise: s.amountPaise,
      categoryId: s.categoryId,
      note: s.note,
    })),
    categoryName: (id) => names.get(id),
    billNames: data.fixedItems.filter((f) => f.isActive).map((f) => f.name),
    format: money,
    budgets: budgets.rows.map((r) => ({ categoryId: r.categoryId, ...r.status })),
  });

  return {
    currency: settings.defaultCurrency,
    locale: settings.locale,
    result,
  };
}

/** Insights' long view: twelve months of savings balance and this year's
 *  everyday spending against last year's (same totals as Home). */
export async function fetchLongView(): Promise<{
  currency: string;
  locale: string;
  savings: SavingsPoint[];
  yoy: ReturnType<typeof yearOverYear>;
}> {
  const user = await requireUser();
  const { settings, today } = await userToday(user.id);
  const y = today.getUTCFullYear();
  const [entries, totals] = await Promise.all([
    listSavings(user.id),
    variableTotalsByMonthCategory(
      user.id,
      new Date(Date.UTC(y - 1, 0, 1)),
      new Date(Date.UTC(y, today.getUTCMonth() + 1, 0)),
    ),
  ]);
  return {
    currency: settings.defaultCurrency,
    locale: settings.locale,
    savings: savingsBalanceByMonth(entries, today),
    yoy: yearOverYear(totals, today),
  };
}
