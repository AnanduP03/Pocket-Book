import type { CategoryType } from "@/db/models/Category";

/** What a category is used for, as the Categories page shows it. */
export type CategoryStat = {
  /** Spending logged this calendar month (Variable categories). */
  monthPaise: number;
  monthCount: number;
  /** Every spending entry, any month. */
  entryCount: number;
  /** Bills filed under it, paused and ended included. */
  billCount: number;
  /** Active bills' smoothed monthly cost (a yearly bill counts 1/12). */
  monthlyBillPaise: number;
  presetCount: number;
};

export const EMPTY_STAT: CategoryStat = {
  monthPaise: 0,
  monthCount: 0,
  entryCount: 0,
  billCount: 0,
  monthlyBillPaise: 0,
  presetCount: 0,
};

type CategoryLike = { id: string; name: string; type: CategoryType; color: string };

export type SectionRow<C extends CategoryLike> = {
  category: C;
  stat: CategoryStat;
  /** The figure the row leads with: this month's spend, or a bill category's monthly cost. */
  amountPaise: number;
  /** amountPaise against the section's largest, 0–1, for the bar. */
  share: number;
};

export type Section<C extends CategoryLike> = {
  rows: SectionRow<C>[];
  totalPaise: number;
};

/**
 * One section of the page: the categories of `type`, biggest first so the
 * bars read as a ranking; categories with nothing yet follow by name.
 */
export function buildSection<C extends CategoryLike>(
  categories: C[],
  stats: Record<string, CategoryStat>,
  type: CategoryType,
): Section<C> {
  const rows = categories
    .filter((c) => c.type === type)
    .map((category) => {
      const stat = stats[category.id] ?? EMPTY_STAT;
      const amountPaise = type === "Variable" ? stat.monthPaise : stat.monthlyBillPaise;
      return { category, stat, amountPaise, share: 0 };
    });
  rows.sort(
    (a, b) =>
      b.amountPaise - a.amountPaise ||
      a.category.name.localeCompare(b.category.name, undefined, { sensitivity: "base" }),
  );
  const max = rows.reduce((m, r) => Math.max(m, r.amountPaise), 0);
  for (const r of rows) r.share = max > 0 ? r.amountPaise / max : 0;
  return { rows, totalPaise: rows.reduce((t, r) => t + r.amountPaise, 0) };
}

/** Anything that would be left pointing at the category if it went. */
export function isInUse(stat: CategoryStat): boolean {
  return stat.entryCount + stat.billCount + stat.presetCount > 0;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "14 entries and 1 quick-log preset": what moves if the category is merged. */
export function describeUse(stat: CategoryStat): string {
  const parts: string[] = [];
  if (stat.entryCount > 0) parts.push(plural(stat.entryCount, "entry", "entries"));
  if (stat.billCount > 0) parts.push(plural(stat.billCount, "bill"));
  if (stat.presetCount > 0) parts.push(plural(stat.presetCount, "quick-log preset"));
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** The row's second line: what the category holds right now. */
export function rowDetail(type: CategoryType, stat: CategoryStat): string {
  if (type === "Variable") {
    if (stat.monthCount > 0) return `${plural(stat.monthCount, "entry", "entries")} this month`;
    return stat.entryCount > 0 ? "Nothing this month" : "Not used yet";
  }
  if (stat.billCount === 0) return "No bills yet";
  return plural(stat.billCount, "bill");
}

/**
 * The colour a new category starts with: the palette colour used least so
 * far (palette order breaks ties), so new categories don't all match.
 */
export function leastUsedColor(palette: readonly string[], used: readonly string[]): string {
  const counts = new Map(palette.map((hex) => [hex.toUpperCase(), 0]));
  for (const hex of used) {
    const key = hex.toUpperCase();
    if (counts.has(key)) counts.set(key, counts.get(key)! + 1);
  }
  let best = palette[0]!;
  let bestCount = Infinity;
  for (const hex of palette) {
    const n = counts.get(hex.toUpperCase())!;
    if (n < bestCount) {
      best = hex;
      bestCount = n;
    }
  }
  return best;
}
