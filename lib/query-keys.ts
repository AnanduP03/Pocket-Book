import type { QueryClient } from "@tanstack/react-query";

/**
 * TanStack Query key factory. Related keys nest under one root per domain
 * (`["fixed", …]`, `["variable", …]`), so invalidating the root refreshes
 * everything that domain owns. Roots match the keys older components still
 * hard-code (`["dashboard"]`, `["savings"]`, `["fixed"]`, `["categories"]`),
 * keeping their invalidations effective during the migration.
 */
export const qk = {
  dashboard: {
    all: ["dashboard"] as const,
    charts: ["dashboard", "charts"] as const,
    breakdowns: ["dashboard", "charts", "breakdowns"] as const,
    daily: ["dashboard", "charts", "daily"] as const,
    wrapup: ["dashboard", "wrapup"] as const,
  },
  fixed: {
    all: ["fixed"] as const,
    list: ["fixed", "list"] as const,
    autoDebit: ["fixed", "auto-debit"] as const,
    missed: ["fixed", "missed"] as const,
    /** Payments for a set of expenses in a month (ids are part of the key). */
    payments: (monthIso: string, ids: readonly string[]) =>
      ["fixed", "payments", monthIso, [...ids].sort().join(",")] as const,
    paymentsRoot: ["fixed", "payments"] as const,
    history: (fixedId: string) => ["fixed", "history", fixedId] as const,
  },
  variable: {
    all: ["variable"] as const,
    list: (filters: unknown) => ["variable", "list", filters] as const,
    listRoot: ["variable", "list"] as const,
    summary: (filters: unknown) => ["variable", "summary", filters] as const,
    summaryRoot: ["variable", "summary"] as const,
  },
  income: {
    all: ["income"] as const,
    overview: ["income", "overview"] as const,
  },
  savings: {
    all: ["savings"] as const,
    list: ["savings", "list"] as const,
    balance: ["savings", "balance"] as const,
  },
  receivables: {
    all: ["receivables"] as const,
    list: ["receivables", "list"] as const,
    recovered: ["receivables", "recovered"] as const,
    recoveries: (id: string) => ["receivables", "recoveries", id] as const,
  },
  categories: {
    all: ["categories"] as const,
  },
} as const;

export type Domain =
  | "fixed"
  | "variable"
  | "income"
  | "savings"
  | "receivables"
  | "categories";

/**
 * Which roots a write in `domain` can affect. Every money write moves the
 * dashboard; recoveries also post to savings, and items that count in free
 * cash write "Lent" spending and "Money back" income; categories feed every
 * list.
 */
export const AFFECTED_ROOTS: Record<Domain, readonly (readonly string[])[]> = {
  fixed: [qk.fixed.all, qk.dashboard.all],
  variable: [qk.variable.all, qk.dashboard.all],
  income: [qk.income.all, qk.dashboard.all],
  savings: [qk.savings.all, qk.dashboard.all],
  receivables: [
    qk.receivables.all,
    qk.savings.all,
    qk.variable.all,
    qk.income.all,
    qk.categories.all,
    qk.dashboard.all,
  ],
  categories: [
    qk.categories.all,
    qk.fixed.all,
    qk.variable.all,
    qk.dashboard.all,
  ],
};

/** Invalidate everything a write in `domain` may have changed. */
export function invalidateFor(
  queryClient: QueryClient,
  ...domains: Domain[]
): Promise<void> {
  const roots = new Map<string, readonly string[]>();
  for (const d of domains) {
    for (const key of AFFECTED_ROOTS[d]) roots.set(key.join("/"), key);
  }
  return Promise.all(
    [...roots.values()].map((queryKey) =>
      queryClient.invalidateQueries({ queryKey }),
    ),
  ).then(() => undefined);
}

/** Cancel in-flight reads for `domain` before an optimistic write. */
export function cancelFor(
  queryClient: QueryClient,
  ...domains: Domain[]
): Promise<void> {
  return Promise.all(
    domains.map((d) => queryClient.cancelQueries({ queryKey: qk[d].all })),
  ).then(() => undefined);
}
