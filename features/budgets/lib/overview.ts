import {
  budgetFor,
  budgetHistory,
  monthlyBudgetStatus,
  settleMonth,
  yearlyBudgetStatus,
  type BudgetEntry,
  type BudgetStatus,
} from "./budget";

export type MonthTotal = {
  year: number;
  /** 0-based. */
  month: number;
  categoryId: string;
  totalPaise: number;
};

export type BudgetRow = {
  categoryId: string;
  entry: BudgetEntry;
  status: BudgetStatus;
  /** Same period last time (last month, or same point last year for a
   *  yearly budget) for "vs previous" — null when there's no data. */
  previousSpentPaise: number | null;
  /** Up to six past months against the budget each had (monthly only). */
  history: { label: string; budgetPaise: number; spentPaise: number; over: boolean }[];
};

export type BudgetOverview = {
  rows: BudgetRow[];
  /** Sum over monthly budgets this month (yearly budgets are separate). */
  monthly: { plannedPaise: number; spentPaise: number; remainingPaise: number };
};

import { MONTH_LABELS_SHORT as MONTHS } from "@/lib/format/date";

const utc = (y: number, m: number, d = 1) => new Date(Date.UTC(y, m, d));

/**
 * Budget status for every category with a budget in force this month.
 * `totals` must cover January of last year → this month so yearly
 * budgets can compare with the same point last year.
 */
export function buildBudgetOverview(args: {
  entriesByCategory: Map<string, BudgetEntry[]>;
  totals: MonthTotal[];
  today: Date;
}): BudgetOverview {
  const { today } = args;
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  const spent = new Map<string, number>();
  for (const t of args.totals) {
    const k = `${t.categoryId}:${t.year}:${t.month}`;
    spent.set(k, (spent.get(k) ?? 0) + t.totalPaise);
  }
  const spentIn = (cat: string, year: number, month: number) =>
    spent.get(`${cat}:${year}:${month}`) ?? 0;
  const spentRange = (cat: string, year: number, fromMonth: number, toMonth: number) => {
    let s = 0;
    for (let i = fromMonth; i <= toMonth; i++) s += spentIn(cat, year, i);
    return s;
  };

  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const daysElapsed = today.getUTCDate();
  const jan1 = Date.UTC(y, 0, 1);
  const daysInYear = (Date.UTC(y + 1, 0, 1) - jan1) / 86_400_000;
  const dayOfYear = (today.getTime() - jan1) / 86_400_000 + 1;
  const hasAny = (cat: string, year: number, month: number) =>
    spent.has(`${cat}:${year}:${month}`);

  // Last month, settled across every monthly budget: unused money in one
  // category first covers overspending in another, and only what's left
  // after that can roll over.
  const prev = utc(y, m - 1);
  const py = prev.getUTCFullYear();
  const pm = prev.getUTCMonth();
  const lastMonth = [];
  for (const [categoryId, history] of args.entriesByCategory) {
    const e = budgetFor(history, prev);
    if (e?.period === "month") {
      lastMonth.push({ categoryId, budgetPaise: e.amountPaise, spentPaise: spentIn(categoryId, py, pm) });
    }
  }
  const leftover = settleMonth(lastMonth);

  const rows: BudgetRow[] = [];
  for (const [categoryId, history] of args.entriesByCategory) {
    const entry = budgetFor(history, utc(y, m));
    if (!entry) continue;
    if (entry.period === "month") {
      const status = monthlyBudgetStatus({
        entry,
        spentPaise: spentIn(categoryId, y, m),
        previous: {
          entry: budgetFor(history, prev),
          spentPaise: spentIn(categoryId, py, pm),
          ...(leftover.has(categoryId) ? { leftoverPaise: leftover.get(categoryId)! } : {}),
        },
        daysElapsed,
        daysInMonth,
      });
      const past = [];
      for (let i = 6; i >= 1; i--) {
        const d = utc(y, m - i);
        past.push({
          label: MONTHS[d.getUTCMonth()]!,
          start: d,
          spentPaise: spentIn(categoryId, d.getUTCFullYear(), d.getUTCMonth()),
        });
      }
      rows.push({
        categoryId,
        entry,
        status,
        previousSpentPaise: hasAny(categoryId, py, pm) ? spentIn(categoryId, py, pm) : null,
        history: budgetHistory(history, past),
      });
    } else {
      const status = yearlyBudgetStatus({
        entry,
        spentPaise: spentRange(categoryId, y, 0, m),
        dayOfYear,
        daysInYear,
      });
      // Last year, January through the same month.
      let any = false;
      for (let i = 0; i <= m; i++) any ||= hasAny(categoryId, y - 1, i);
      rows.push({
        categoryId,
        entry,
        status,
        previousSpentPaise: any ? spentRange(categoryId, y - 1, 0, m) : null,
        history: [],
      });
    }
  }

  // Over first, then watch, then by how much is used.
  const rank = { over: 0, watch: 1, under: 2 } as const;
  rows.sort(
    (a, b) =>
      rank[a.status.state] - rank[b.status.state] ||
      (b.status.usedRatio ?? 0) - (a.status.usedRatio ?? 0),
  );

  const monthlyRows = rows.filter((r) => r.status.period === "month");
  const plannedPaise = monthlyRows.reduce((s, r) => s + r.status.plannedPaise, 0);
  const spentPaise = monthlyRows.reduce((s, r) => s + r.status.spentPaise, 0);
  return {
    rows,
    monthly: { plannedPaise, spentPaise, remainingPaise: plannedPaise - spentPaise },
  };
}
