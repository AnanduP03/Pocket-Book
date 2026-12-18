"use client";

import { useMemo } from "react";
import { formatCurrency } from "@/lib/format/money";
import { receivablesSummary } from "../lib/summary";
import type { PlainReceivable } from "@/db/repositories/receivables";

type Props = {
  items: PlainReceivable[];
  recovered: Record<string, number>;
  currency: string;
  locale: string;
};

export function ReceivablesHeroCard({ items, recovered, currency, locale }: Props) {
  const summary = useMemo(
    () => receivablesSummary(items, new Map(Object.entries(recovered))),
    [items, recovered],
  );

  return (
    <section
      aria-label="Receivables summary"
      className="rounded-[var(--radius-card)] border border-(--border) bg-(--surface) px-5 py-4"
    >
      <div className="flex flex-col gap-1">
        <p className="text-caption uppercase tracking-[0.18em] text-(--muted)">
          Outstanding
        </p>
        <p className="font-display text-4xl tabular-nums tracking-tight text-(--text) lg:text-5xl">
          {formatCurrency(summary.outstandingPaise, currency, locale)}
        </p>
        <p className="text-xs text-(--muted)">
          Across {summary.activeCount}{" "}
          {summary.activeCount === 1 ? "open item" : "open items"}
          {summary.overdueCount > 0 ? ` · ${summary.overdueCount} overdue` : ""}
        </p>
      </div>
      <div className="mt-4 flex gap-6 border-t border-(--border) pt-3 text-sm">
        <div>
          <p className="text-caption uppercase tracking-[0.14em] text-(--muted)">
            Recovered
          </p>
          <p className="tabular-nums text-(--text)">
            {formatCurrency(summary.recoveredPaise, currency, locale)}
          </p>
        </div>
        <div>
          <p className="text-caption uppercase tracking-[0.14em] text-(--muted)">
            Overdue
          </p>
          <p
            className={
              summary.overdueCount > 0
                ? "tabular-nums text-(--text)"
                : "tabular-nums text-(--muted)"
            }
          >
            {summary.overdueCount}
          </p>
        </div>
      </div>
    </section>
  );
}
