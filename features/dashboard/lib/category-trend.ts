import type { PlainCategory } from "@/db/repositories/categories";
import type { CategoryWithTrend } from "../queries";

/** Months that had any spending at all (fixed or variable). */
export function activeMonths<
  T extends { variableByCategory: Map<string, number>; fixedByCategory: Map<string, number> },
>(months: T[]): T[] {
  const total = (m: Map<string, number>) => {
    let s = 0;
    for (const v of m.values()) s += v;
    return s;
  };
  return months.filter(
    (m) => total(m.variableByCategory) + total(m.fixedByCategory) > 0,
  );
}

/**
 * Per-category spend for one month against the average of `trailing`
 * months (pass only active ones, see activeMonths). A category absent from
 * a trailing month counts 0 for it: not buying coffee one month is real.
 * deltaPct is one decimal; null when there's no average to compare to.
 */
export function computeBreakdown(
  current: Map<string, number>,
  trailing: Map<string, number>[],
  categoryById: Map<string, Pick<PlainCategory, "name" | "color" | "type">>,
  type: "Fixed" | "Variable",
): CategoryWithTrend[] {
  const out: CategoryWithTrend[] = [];
  const ids = new Set<string>(current.keys());
  for (const m of trailing) for (const id of m.keys()) ids.add(id);

  for (const id of ids) {
    const cat = categoryById.get(id);
    if (!cat || cat.type !== type) continue;
    const paise = current.get(id) ?? 0;
    if (paise === 0) continue;
    const sumTrailing = trailing.reduce((s, m) => s + (m.get(id) ?? 0), 0);
    const avg = trailing.length > 0 ? Math.round(sumTrailing / trailing.length) : 0;
    const delta = paise - avg;
    const deltaPct = avg > 0 ? Math.round((delta / avg) * 1000) / 10 : null;
    out.push({
      categoryId: id,
      name: cat.name,
      color: cat.color,
      type: cat.type,
      paise,
      avgPaise: avg,
      deltaPaise: delta,
      deltaPct,
    });
  }

  out.sort((a, b) => b.paise - a.paise);
  return out;
}
