"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { BudgetBar, budgetCaption } from "@/features/budgets/components/BudgetBar";
import { budgetState } from "@/features/budgets/lib/budget";
import { formatCurrency } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import { comparisonPhrase } from "../lib/comparison";
import { describeRange, periodLabel } from "../lib/filters";
import type { VariableRangeSummary } from "@/db/repositories/variable";
import type { PlainCategory } from "@/db/repositories/categories";

/** A category's monthly budget in force this month. */
export type MonthBudget = { plannedPaise: number; elapsedRatio: number };

type Props = {
  summary: VariableRangeSummary;
  categories: PlainCategory[];
  /** Only when the view is this month, unfiltered except by category. */
  budgets: Record<string, MonthBudget> | null;
  hasAnyBudget: boolean;
  selectedCategoryIds: string[];
  onToggleCategory: (id: string) => void;
  currency: string;
  locale: string;
  today: Date;
  isFetching: boolean;
};

const TOP = 5;

/**
 * What you spent, how that compares, and where it went. The comparison is
 * like for like (see lib/comparison.ts); the average divides by the days
 * that have actually passed.
 */
export function SpendingSummary({
  summary,
  categories,
  budgets,
  hasAnyBudget,
  selectedCategoryIds,
  onToggleCategory,
  currency,
  locale,
  today,
  isFetching,
}: Props) {
  const [showAll, setShowAll] = useState(false);
  const money = (p: number) => formatCurrency(p, currency, locale);
  const view = describeRange(summary.rangeStart, summary.rangeEnd, today);
  const heading =
    view.kind === "month"
      ? view.year === today.getUTCFullYear() && view.month === today.getUTCMonth()
        ? "Spent this month"
        : `Spent in ${periodLabel(view, summary.rangeStart, summary.rangeEnd, today, locale)}`
      : view.kind === "preset"
        ? { "last-30": "Spent in the last 30 days", "last-90": "Spent in the last 90 days", "this-year": "Spent this year", all: "Spent in total" }[view.id]
        : `Spent, ${periodLabel(view, summary.rangeStart, summary.rangeEnd, today, locale)}`;
  const perDay = summary.count > 0 ? Math.round(summary.totalPaise / Math.max(1, summary.elapsedDays)) : null;

  const prior = summary.previousPeriodTotalPaise;
  const comparison =
    summary.comparison && prior !== null && prior > 0 ? { phrase: comparisonPhrase(summary.comparison), prior } : null;
  const delta = comparison ? summary.totalPaise - comparison.prior : 0;
  const same = comparison ? Math.abs(delta) / comparison.prior < 0.02 : false;

  const byId = new Map(categories.map((c) => [c.id, c]));
  const rows = summary.byCategory;
  const shown = showAll ? rows : rows.slice(0, TOP);
  const max = rows[0]?.totalPaise ?? 0;

  return (
    <section
      aria-label="Spending summary"
      className={cn("flex flex-col gap-5 transition-opacity", isFetching && "opacity-60")}
    >
      <div aria-live="polite" className="flex flex-col gap-1">
        <p className="text-sm text-(--muted)">
          {heading}
        </p>
        <p className="font-display pb-num text-5xl tracking-tight text-(--text)">{money(summary.totalPaise)}</p>
        {summary.count > 0 ? (
          <p className="text-sm text-(--muted)">
            {perDay !== null ? `${money(perDay)} a day` : null}
            {perDay !== null ? " · " : null}
            {summary.count} {summary.count === 1 ? "purchase" : "purchases"}
          </p>
        ) : null}
        {comparison ? (
          <p className={cn("text-sm", same ? "text-(--muted)" : delta > 0 ? "text-(--warning-text)" : "text-(--success-text)")}>
            {same
              ? `About the same as ${comparison.phrase}`
              : `${money(Math.abs(delta))} ${delta > 0 ? "more" : "less"} than ${comparison.phrase}`}
          </p>
        ) : null}
      </div>

      {rows.length > 0 ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between px-1">
            <h2 className="text-sm font-semibold text-(--muted)">Where it went</h2>
            {budgets ? (
              <Link href="/budgets" className="text-sm font-medium text-(--muted) hover:text-(--text)">
                {hasAnyBudget ? "Budgets" : "Set budgets"}
              </Link>
            ) : null}
          </div>
          <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
            {shown.map((row) => {
              const c = byId.get(row.categoryId);
              const b = budgets?.[row.categoryId];
              const selected = selectedCategoryIds.includes(row.categoryId);
              const share = summary.totalPaise > 0 ? Math.round((row.totalPaise / summary.totalPaise) * 100) : 0;
              const state = b ? budgetState(row.budgetedPaise, b.plannedPaise, b.elapsedRatio) : null;
              return (
                <li key={row.categoryId}>
                  <button
                    type="button"
                    onClick={() => onToggleCategory(row.categoryId)}
                    aria-pressed={selected}
                    className={cn(
                      "flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-(--surface-2)/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)",
                      selected && "bg-(--accent)/10",
                    )}
                  >
                    {c ? <CategoryIcon name={c.icon} color={c.color} size="sm" /> : null}
                    <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-sm font-medium text-(--text)">{c?.name ?? "Unknown"}</span>
                        <span className="pb-num shrink-0 text-sm font-semibold text-(--text)">{money(row.totalPaise)}</span>
                      </span>
                      {b && state ? (
                        <>
                          <BudgetBar
                            usedRatio={b.plannedPaise > 0 ? row.budgetedPaise / b.plannedPaise : null}
                            elapsedRatio={b.elapsedRatio}
                            state={state}
                            className="h-1.5"
                          />
                          <span
                            className={cn(
                              "text-xs",
                              state === "over" ? "text-(--danger-text)" : state === "watch" ? "text-(--warning-text)" : "text-(--muted)",
                            )}
                          >
                            {budgetCaption(b.plannedPaise - row.budgetedPaise, state, money)}
                            {state === "over" ? " · budget " : " of "}
                            {money(b.plannedPaise)}
                            {row.budgetedPaise < row.totalPaise
                              ? `, without ${money(row.totalPaise - row.budgetedPaise)} in groups`
                              : null}
                          </span>
                        </>
                      ) : (
                        <span className="flex items-center gap-2">
                          <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-(--surface-2)">
                            <span
                              className="block h-full rounded-full"
                              style={{
                                width: `${max > 0 ? Math.max(2, (row.totalPaise / max) * 100) : 0}%`,
                                backgroundColor: c?.color ?? "var(--muted)",
                              }}
                            />
                          </span>
                          <span className="pb-num w-9 shrink-0 text-right text-xs text-(--muted)">{share}%</span>
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {rows.length > TOP ? (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
              className="flex min-h-11 items-center gap-1 self-start px-1 text-sm font-medium text-(--muted) hover:text-(--text)"
            >
              <ChevronDown className={cn("h-4 w-4 transition-transform", showAll && "rotate-180")} aria-hidden />
              {showAll ? "Show fewer" : `Show all ${rows.length}`}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
