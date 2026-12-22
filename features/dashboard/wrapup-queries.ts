import "server-only";
import { listCategories } from "@/db/repositories/categories";
import {
  getSavingsBalanceByGoal,
  sumSavingsInRange,
} from "@/db/repositories/savings";
import { variableDayCategoryTotals } from "@/db/repositories/variable-reports";
import { getSettings } from "@/db/repositories/settings";
import { loadIncomeLedger } from "@/db/repositories/income";
import { incomeForMonth } from "@/features/income/lib/ledger";
import { listFixed } from "@/db/repositories/fixed";
import { listPaymentsAttributedToRange } from "@/db/repositories/payments";
import { fixedSpendForMonth } from "@/features/fixed/lib/fixed-spend";
import { monthWindowUtc } from "@/features/savings/lib/month-surplus";
import { todayInTimeZone } from "@/lib/format/date";
import { requireUser } from "@/lib/auth/server";

const MONTH_LABELS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export type WrapupTone = "tight" | "brisk" | "steady" | "surplus";

export type WrapupTopCategory = {
  name: string;
  color: string;
  paise: number;
};

export type WrapupStandoutDay = {
  /** ISO yyyy-mm-dd */
  date: string;
  totalPaise: number;
  topCategoryName: string | null;
};

export type MonthEndWrapup = {
  /** Stable id like "2026-05" so the client can flag "seen" once per month. */
  monthId: string;
  monthLabel: string;
  year: number;
  month: number;
  tone: WrapupTone;
  /** Tagline shown on screen 1. Pre-computed server-side for consistency. */
  headline: string;
  totalSpendPaise: number;
  incomePaise: number;
  freeCashPaise: number;
  topCategories: WrapupTopCategory[];
  standoutDay: WrapupStandoutDay | null;
  daysUnderAverage: number;
  daysInMonth: number;
  savingsDeltaPaise: number;
  topGoalName: string | null;
  topGoalProgressPct: number | null;
};

function classifyTone(
  freeCash: number,
  totalSpend: number,
  income: number,
): WrapupTone {
  if (income <= 0) return "steady";
  if (freeCash < 0) return "tight";
  if (freeCash >= income * 0.25) return "surplus";
  if (totalSpend > income * 0.85) return "brisk";
  return "steady";
}

/**
 * Compute the previous calendar month's wrap-up. Bundles enough server-
 * computed signal that the client just renders five screens of swipe-able
 * narrative without doing math.
 */
export async function fetchMonthEndWrapup(): Promise<MonthEndWrapup | null> {
  const user = await requireUser();
  const settings = await getSettings(user.id);
  const today = todayInTimeZone(settings.timeZone);

  // Previous calendar month in the user's zone — handles year wrap.
  const w = monthWindowUtc(today, -1);
  const monthIdx = w.start.getUTCMonth();
  const year = w.start.getUTCFullYear();
  const monthId = w.periodKey;

  // Aggregations only: no expense rows are loaded.
  const [
    fixedItems,
    dayCategoryRows,
    incomes,
    categories,
    savingsDeltaPaise,
    savingsBalanceByGoal,
    payments,
  ] = await Promise.all([
    listFixed(user.id),
    variableDayCategoryTotals(user.id, w.start, w.nextStart),
    loadIncomeLedger(user.id, w.start, w.nextStart),
    listCategories(user.id),
    sumSavingsInRange(user.id, w.start, w.nextStart),
    getSavingsBalanceByGoal(user.id),
    listPaymentsAttributedToRange(user.id, w.start, w.nextStart),
  ]);

  if (dayCategoryRows.length === 0 && fixedItems.length === 0) {
    // No data — nothing meaningful to wrap up.
    return null;
  }

  // Sums. A closed month's fixed spend is what was actually paid.
  const incomePaise = incomeForMonth(incomes, w.start);
  const fixedPaise = fixedSpendForMonth({
    monthStart: w.start,
    nextMonthStart: w.nextStart,
    today,
    fixedItems,
    payments,
  }).totalPaise;
  let variablePaise = 0;
  const byCategory = new Map<string, number>();
  for (const r of dayCategoryRows) {
    variablePaise += r.totalPaise;
    byCategory.set(r.categoryId, (byCategory.get(r.categoryId) ?? 0) + r.totalPaise);
  }
  const totalSpendPaise = fixedPaise + variablePaise;
  const freeCashPaise = incomePaise - totalSpendPaise;

  const tone = classifyTone(freeCashPaise, totalSpendPaise, incomePaise);

  // Top variable categories — bigger spend first.
  const categoryById = new Map(categories.map((c) => [c.id, c] as const));
  const topCategories: WrapupTopCategory[] = [];
  const sortedByPaise = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
  for (const [id, paise] of sortedByPaise.slice(0, 3)) {
    const cat = categoryById.get(id);
    if (!cat) continue;
    topCategories.push({ name: cat.name, color: cat.color, paise });
  }

  // Standout day = highest single-day spend (variable only — fixed bills
  // skew toward "rent day" otherwise). The day's top category is the one
  // holding its largest single expense.
  const byDay = new Map<string, { paise: number; topCat: string | null; topCatPaise: number }>();
  for (const r of dayCategoryRows) {
    const existing = byDay.get(r.date) ?? { paise: 0, topCat: null, topCatPaise: 0 };
    existing.paise += r.totalPaise;
    const cat = categoryById.get(r.categoryId);
    if (cat && r.maxSinglePaise > existing.topCatPaise) {
      existing.topCat = cat.name;
      existing.topCatPaise = r.maxSinglePaise;
    }
    byDay.set(r.date, existing);
  }
  let standoutDay: WrapupStandoutDay | null = null;
  for (const [date, d] of byDay) {
    if (
      !standoutDay ||
      d.paise > standoutDay.totalPaise ||
      (d.paise === standoutDay.totalPaise && date < standoutDay.date)
    ) {
      standoutDay = { date, totalPaise: d.paise, topCategoryName: d.topCat };
    }
  }

  // Days under daily average.
  const daysInMonth = w.daysInMonth;
  const dailyAvg = variablePaise / daysInMonth;
  let daysUnderAverage = 0;
  // Iterate every day of the month, including zero-spend days.
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${year}-${String(monthIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const dayPaise = byDay.get(key)?.paise ?? 0;
    if (dayPaise <= dailyAvg) daysUnderAverage++;
  }

  // Top goal: highest progress % among the user's named goals (if any).
  // Per-goal balance comes from a single MongoDB aggregation rather
  // than client-side summing, so it stays cheap as savings history grows.
  let topGoalName: string | null = null;
  let topGoalProgressPct: number | null = null;
  if (settings.savingsGoals.length > 0) {
    let bestPct = -1;
    for (const g of settings.savingsGoals) {
      const cur = Math.max(0, savingsBalanceByGoal.get(g.id) ?? 0);
      const pct = Math.min(100, (cur / g.amountPaise) * 100);
      if (pct > bestPct) {
        bestPct = pct;
        topGoalName = g.name;
        topGoalProgressPct = Math.round(pct);
      }
    }
  }

  // Headline copy. Tone + month carries most of the meaning.
  const monthLabel = MONTH_LABELS_LONG[monthIdx] ?? "Last month";
  const toneAdj: Record<WrapupTone, string> = {
    tight: "tight",
    brisk: "brisk",
    steady: "steady",
    surplus: "generous",
  };
  const headline = `${monthLabel} was a ${toneAdj[tone]} month.`;

  return {
    monthId,
    monthLabel,
    year,
    month: monthIdx,
    tone,
    headline,
    totalSpendPaise,
    incomePaise,
    freeCashPaise,
    topCategories,
    standoutDay,
    daysUnderAverage,
    daysInMonth,
    savingsDeltaPaise,
    topGoalName,
    topGoalProgressPct,
  };
}
