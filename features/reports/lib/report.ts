import { budgetFor, type BudgetEntry } from "@/features/budgets/lib/budget";
import { rowsToCsv } from "@/lib/api/csv";

export type ReportMonth = {
  label: string;
  year: number;
  /** 0-based. */
  month: number;
  /** The current month: bills include what's still due, spending is so far. */
  partial: boolean;
  incomePaise: number;
  fixedPaise: number;
  variablePaise: number;
  variableByCategory: Record<string, number>;
  fixedByCategory: Record<string, number>;
};

export type ReportCategory = {
  id: string;
  name: string;
  type: "Fixed" | "Variable";
  totalPaise: number;
  /** Share of all outgoings (bills + spending) in the range, 0..1. */
  share: number;
  monthlyAveragePaise: number;
};

export type ReportBudget = {
  categoryId: string;
  name: string;
  /** Sum of the monthly budget in force each month (months without one skipped). */
  budgetedPaise: number;
  spentPaise: number;
  monthsBudgeted: number;
  monthsOver: number;
};

export type Report = {
  months: (ReportMonth & { freeCashPaise: number })[];
  totals: { incomePaise: number; fixedPaise: number; variablePaise: number; freeCashPaise: number; savingsRate: number | null };
  categories: ReportCategory[];
  budgets: ReportBudget[];
};

export function buildReport(args: {
  months: ReportMonth[];
  categories: { id: string; name: string; type: "Fixed" | "Variable" }[];
  /** Budget history per category (monthly budgets only are reported). */
  budgets?: Map<string, BudgetEntry[]>;
}): Report {
  const months = args.months.map((m) => ({
    ...m,
    freeCashPaise: m.incomePaise - m.fixedPaise - m.variablePaise,
  }));
  const sum = (f: (m: ReportMonth) => number) => months.reduce((s, m) => s + f(m), 0);
  const incomePaise = sum((m) => m.incomePaise);
  const fixedPaise = sum((m) => m.fixedPaise);
  const variablePaise = sum((m) => m.variablePaise);
  const freeCashPaise = incomePaise - fixedPaise - variablePaise;
  const outgoings = fixedPaise + variablePaise;

  const byCat = new Map<string, number>();
  for (const m of months) {
    for (const rec of [m.variableByCategory, m.fixedByCategory]) {
      for (const [id, p] of Object.entries(rec)) byCat.set(id, (byCat.get(id) ?? 0) + p);
    }
  }
  const meta = new Map(args.categories.map((c) => [c.id, c] as const));
  const categories: ReportCategory[] = [...byCat]
    .filter(([, p]) => p !== 0)
    .map(([id, totalPaise]) => {
      const c = meta.get(id);
      return {
        id,
        name: c?.name ?? "Deleted category",
        type: c?.type ?? (months.some((m) => id in m.fixedByCategory) ? "Fixed" : "Variable"),
        totalPaise,
        share: outgoings > 0 ? totalPaise / outgoings : 0,
        monthlyAveragePaise: Math.round(totalPaise / Math.max(1, months.length)),
      };
    })
    .sort((a, b) => b.totalPaise - a.totalPaise);

  const budgets: ReportBudget[] = [];
  for (const [categoryId, history] of args.budgets ?? []) {
    const row: ReportBudget = {
      categoryId,
      name: meta.get(categoryId)?.name ?? "Deleted category",
      budgetedPaise: 0,
      spentPaise: 0,
      monthsBudgeted: 0,
      monthsOver: 0,
    };
    for (const m of months) {
      const e = budgetFor(history, new Date(Date.UTC(m.year, m.month, 1)));
      if (!e || e.period !== "month") continue;
      const spent = m.variableByCategory[categoryId] ?? 0;
      row.monthsBudgeted++;
      row.budgetedPaise += e.amountPaise;
      row.spentPaise += spent;
      if (spent > e.amountPaise) row.monthsOver++;
    }
    if (row.monthsBudgeted > 0) budgets.push(row);
  }
  budgets.sort((a, b) => b.spentPaise - a.spentPaise);

  return {
    months,
    totals: {
      incomePaise,
      fixedPaise,
      variablePaise,
      freeCashPaise,
      savingsRate: incomePaise > 0 ? freeCashPaise / incomePaise : null,
    },
    categories,
    budgets,
  };
}

/** Rupees with two decimals: spreadsheet-friendly, no symbols or grouping. */
const amt = (p: number) => (p / 100).toFixed(2);

/**
 * The report as one CSV with labelled sections (summary by month, then
 * categories, then budgets). Amounts in major units with 2 decimals; the
 * currency code and the generation time head the file.
 */
export function reportToCsv(
  r: Report,
  meta: { currency: string; generatedAt: Date; from: string; to: string },
): string {
  const lines: string[] = [
    rowsToCsv(
      [
        { field: "Report", value: "Pocketbook financial summary" },
        { field: "Period", value: `${meta.from} to ${meta.to}` },
        { field: "Currency", value: meta.currency },
        { field: "Generated", value: meta.generatedAt.toISOString() },
      ],
      ["field", "value"],
    ),
    "",
    rowsToCsv(
      [
        ...r.months.map((m) => ({
          month: m.label + (m.partial ? " (in progress)" : ""),
          income: amt(m.incomePaise),
          bills: amt(m.fixedPaise),
          spending: amt(m.variablePaise),
          free_cash: amt(m.freeCashPaise),
        })),
        {
          month: "Total",
          income: amt(r.totals.incomePaise),
          bills: amt(r.totals.fixedPaise),
          spending: amt(r.totals.variablePaise),
          free_cash: amt(r.totals.freeCashPaise),
        },
      ],
      ["month", "income", "bills", "spending", "free_cash"],
    ),
    "",
    rowsToCsv(
      r.categories.map((c) => ({
        category: c.name,
        type: c.type === "Fixed" ? "Bills" : "Spending",
        total: amt(c.totalPaise),
        share_percent: (c.share * 100).toFixed(1),
        monthly_average: amt(c.monthlyAveragePaise),
      })),
      ["category", "type", "total", "share_percent", "monthly_average"],
    ),
  ];
  if (r.budgets.length > 0) {
    lines.push(
      "",
      rowsToCsv(
        r.budgets.map((b) => ({
          budget_category: b.name,
          budgeted: amt(b.budgetedPaise),
          spent: amt(b.spentPaise),
          difference: amt(b.budgetedPaise - b.spentPaise),
          months_budgeted: b.monthsBudgeted,
          months_over: b.monthsOver,
        })),
        ["budget_category", "budgeted", "spent", "difference", "months_budgeted", "months_over"],
      ),
    );
  }
  return lines.join("\n");
}
