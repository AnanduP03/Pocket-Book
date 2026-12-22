import "server-only";
import { listBudgets } from "@/db/repositories/budgets";
import { listCategories, type PlainCategory } from "@/db/repositories/categories";
import { getSettings } from "@/db/repositories/settings";
import { variableTotalsByMonthCategory } from "@/db/repositories/variable";
import { requireUser } from "@/lib/auth/server";
import { todayInTimeZone } from "@/lib/format/date";
import type { BudgetEntry } from "./lib/budget";
import { buildBudgetOverview, type BudgetOverview } from "./lib/overview";

export type BudgetsPageData = BudgetOverview & {
  currency: string;
  locale: string;
  today: Date;
  /** Variable categories, for names / icons and the "add a budget" list. */
  categories: PlainCategory[];
  /** Each category's budget in force now (for the edit form). */
  current: Record<string, BudgetEntry>;
  /** This month's spend for categories without a budget (to suggest one). */
  unbudgetedSpend: Record<string, number>;
};

export async function fetchBudgets(userId?: string): Promise<BudgetsPageData> {
  const uid = userId ?? (await requireUser()).id;
  const settings = await getSettings(uid);
  const today = todayInTimeZone(settings.timeZone);
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  // January last year → end of this month: yearly budgets compare with
  // last year to date (which also covers six months of monthly history).
  const from = new Date(Date.UTC(y - 1, 0, 1));
  const lastDay = new Date(Date.UTC(y, m + 1, 0));
  const [budgets, categories, totals] = await Promise.all([
    listBudgets(uid),
    listCategories(uid, { type: "Variable" }),
    variableTotalsByMonthCategory(uid, from, lastDay),
  ]);

  const known = new Set(categories.map((c) => c.id));
  const entriesByCategory = new Map<string, BudgetEntry[]>();
  for (const b of budgets) {
    if (!known.has(b.categoryId)) continue; // deleted category
    const list = entriesByCategory.get(b.categoryId) ?? [];
    list.push(b);
    entriesByCategory.set(b.categoryId, list);
  }
  const overview = buildBudgetOverview({ entriesByCategory, totals, today });
  const current: Record<string, BudgetEntry> = {};
  for (const r of overview.rows) current[r.categoryId] = r.entry;
  const unbudgetedSpend: Record<string, number> = {};
  for (const t of totals) {
    if (t.year !== y || t.month !== m || current[t.categoryId]) continue;
    unbudgetedSpend[t.categoryId] = (unbudgetedSpend[t.categoryId] ?? 0) + t.totalPaise;
  }
  return {
    ...overview,
    currency: settings.defaultCurrency,
    locale: settings.locale,
    today,
    categories,
    current,
    unbudgetedSpend,
  };
}
