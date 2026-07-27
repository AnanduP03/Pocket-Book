"use client";

import { useMemo } from "react";
import { formatCurrency } from "@/lib/format/money";
import type { HeroViewModel } from "../lib/hero-view-model";
import type { PlainCategory } from "@/db/repositories/categories";

type Props = {
  annual: HeroViewModel["annual"];
  categories: PlainCategory[];
  currency: string;
  locale: string;
};

const MAX_BARS = 6;

/**
 * Analytical view of recurring cost over time: annual spend, monthly
 * average, the mix of monthly bills vs subscriptions, and a per-category
 * breakdown drawn as share-of-total bars (plain divs, no chart lib).
 * Renders nothing when there's no active recurring spend.
 */
export function AnnualSummary({ annual, categories, currency, locale }: Props) {
  const categoryById = useMemo(() => {
    const m = new Map<string, PlainCategory>();
    for (const c of categories) m.set(c.id, c);
    return m;
  }, [categories]);

  if (annual.totalPaise <= 0) return null;

  const money = (paise: number) => formatCurrency(paise, currency, locale);

  // Show the top categories individually and roll the rest into "Other"
  // so the breakdown stays a short, scannable list.
  const slices = annual.byCategory;
  const head = slices.slice(0, MAX_BARS);
  const restPaise = slices
    .slice(MAX_BARS)
    .reduce((s, x) => s + x.paise, 0);

  const bars = head.map((s) => {
    const cat = categoryById.get(s.categoryId);
    return {
      key: s.categoryId,
      name: cat?.name ?? "Uncategorized",
      color: cat?.color ?? "var(--muted)",
      paise: s.paise,
    };
  });
  if (restPaise > 0) {
    bars.push({
      key: "__other__",
      name: "Other",
      color: "var(--muted)",
      paise: restPaise,
    });
  }

  return (
    <section
      aria-label="Annual outlay"
      className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-(--border) bg-(--surface) px-5 py-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="flex flex-col gap-1">
          <p className="text-[11px] uppercase tracking-[0.18em] text-(--muted)">
            Annual outlay
          </p>
          <p className="font-display text-2xl tabular-nums tracking-tight text-(--text)">
            ≈ {money(annual.totalPaise)}
            <span className="ml-1 align-baseline text-xs font-normal text-(--muted)">
              / year
            </span>
          </p>
          <p className="text-xs text-(--muted)">
            ≈ {money(annual.monthlyEquivPaise)} / month average
          </p>
        </div>
        <p className="text-[11px] tabular-nums text-(--muted)">
          {annual.monthlyBills}{" "}
          {annual.monthlyBills === 1 ? "monthly bill" : "monthly bills"}
          {" · "}
          {annual.subscriptions}{" "}
          {annual.subscriptions === 1 ? "subscription" : "subscriptions"}
        </p>
      </div>

      {bars.length > 0 ? (
        <ul className="flex flex-col gap-2.5 border-t border-(--border) pt-4">
          {bars.map((b) => {
            const pct = Math.round((b.paise / annual.totalPaise) * 100);
            return (
              <li key={b.key} className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-3 text-xs">
                  <span className="truncate text-(--text)">{b.name}</span>
                  <span className="shrink-0 tabular-nums text-(--muted)">
                    {money(b.paise)}
                    <span className="ml-1.5">{pct}%</span>
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={`${b.name} share of annual outlay`}
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-1.5 w-full overflow-hidden rounded-full bg-(--surface-2)"
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(pct, 2)}%`,
                      backgroundColor: b.color,
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
