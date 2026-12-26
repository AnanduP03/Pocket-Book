import {
  daysAgoUtc,
  endOfMonthUtc,
  startOfMonthUtc,
  toDateInputValue,
} from "@/lib/format/date";

/** What can be picked on the export page, in the order it is listed. */
export const EXPORT_KINDS = [
  "spending",
  "income",
  "bills",
  "billPayments",
  "savings",
  "budgets",
  "owed",
  "cardBills",
  "categories",
] as const;

export type ExportKind = (typeof EXPORT_KINDS)[number];

export const KIND_LABELS: Record<ExportKind, string> = {
  spending: "Spending",
  income: "Income",
  bills: "Bills",
  billPayments: "Bill payments",
  savings: "Savings",
  budgets: "Budgets",
  owed: "Owed to you",
  cardBills: "Card bills",
  categories: "Categories",
};

/** Lists rather than dated entries: a date range doesn't narrow them. */
const UNDATED: ReadonlySet<ExportKind> = new Set(["bills", "budgets", "owed", "categories"]);

export function undatedKinds(kinds: readonly ExportKind[]): ExportKind[] {
  return kinds.filter((k) => UNDATED.has(k));
}

/** ISO date strings (YYYY-MM-DD); a null bound means open-ended on that side. */
export type ExportRange = { start: string | null; end: string | null };

export type ExportPeriod = "all" | "this-month" | "last-month" | "last-90" | "this-year" | "custom";

export const PERIOD_OPTIONS: { id: ExportPeriod; label: string }[] = [
  { id: "all", label: "All time" },
  { id: "this-month", label: "This month" },
  { id: "last-month", label: "Last month" },
  { id: "last-90", label: "Last 90 days" },
  { id: "this-year", label: "This year" },
  { id: "custom", label: "Pick dates" },
];

/** The dates a period covers. `today` is the user's day, UTC-midnight. */
export function periodRange(period: Exclude<ExportPeriod, "custom">, today: Date): ExportRange {
  const range = (start: Date, end: Date) => ({
    start: toDateInputValue(start),
    end: toDateInputValue(end),
  });
  switch (period) {
    case "all":
      return { start: null, end: null };
    case "this-month":
      return range(startOfMonthUtc(today), endOfMonthUtc(today));
    case "last-month": {
      const prev = daysAgoUtc(1, startOfMonthUtc(today));
      return range(startOfMonthUtc(prev), prev);
    }
    case "last-90":
      return range(daysAgoUtc(89, today), today);
    case "this-year":
      return {
        start: `${today.getUTCFullYear()}-01-01`,
        end: `${today.getUTCFullYear()}-12-31`,
      };
  }
}

/** "Bills", "Bills and Budgets", "Bills, Budgets and Categories". */
export function listLabels(kinds: readonly ExportKind[]): string {
  const names = kinds.map((k) => KIND_LABELS[k]);
  const last = names.pop();
  if (!last) return "";
  return names.length === 0 ? last : `${names.join(", ")} and ${last}`;
}
