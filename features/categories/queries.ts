import "server-only";
import {
  listCategories,
  variableCountsByCategory,
  type PlainCategory,
} from "@/db/repositories/categories";
import { listFixed } from "@/db/repositories/fixed";
import { getSettings } from "@/db/repositories/settings";
import { recurringCost } from "@/features/fixed/lib/recurring-cost";
import { startOfMonthUtc, startOfNextMonthUtc, todayInTimeZone } from "@/lib/format/date";
import { EMPTY_STAT, type CategoryStat } from "./lib/overview";

export type CategoryOverview = {
  categories: PlainCategory[];
  stats: Record<string, CategoryStat>;
  currency: string;
  locale: string;
};

/** Everything the Categories page shows: the list plus what each one holds. */
export async function loadCategoryOverview(userId: string): Promise<CategoryOverview> {
  const settings = await getSettings(userId);
  const today = todayInTimeZone(settings.timeZone);
  const [categories, counts, bills] = await Promise.all([
    listCategories(userId),
    variableCountsByCategory(userId, startOfMonthUtc(today), startOfNextMonthUtc(today)),
    listFixed(userId),
  ]);

  const stats: Record<string, CategoryStat> = {};
  const get = (id: string) => (stats[id] ??= { ...EMPTY_STAT });
  for (const c of counts) {
    const s = get(c.categoryId);
    s.entryCount = c.entryCount;
    s.monthCount = c.monthCount;
    s.monthPaise = c.monthPaise;
  }
  const billsByCategory = new Map<string, typeof bills>();
  for (const b of bills) {
    const list = billsByCategory.get(b.categoryId) ?? [];
    list.push(b);
    billsByCategory.set(b.categoryId, list);
  }
  for (const [id, list] of billsByCategory) {
    const s = get(id);
    s.billCount = list.length;
    s.monthlyBillPaise = recurringCost(list, today).monthlyPaise;
  }
  for (const p of settings.quickPresets) get(p.categoryId).presetCount++;

  return { categories, stats, currency: settings.defaultCurrency, locale: settings.locale };
}
