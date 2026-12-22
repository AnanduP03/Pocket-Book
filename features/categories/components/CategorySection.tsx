"use client";

import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import type { PlainCategory } from "@/db/repositories/categories";
import { formatCurrency } from "@/lib/format/money";
import { rowDetail, type Section } from "../lib/overview";
import { CategoryIcon } from "./CategoryIcon";

type Props = {
  id: string;
  title: string;
  /** What the total means: "this month", "a month on average". */
  totalLabel: string;
  section: Section<PlainCategory>;
  currency: string;
  locale: string;
  empty: ReactNode;
  onOpen: (c: PlainCategory) => void;
};

/**
 * One group of categories as a single list. Rows lead with the amount and
 * a bar sized against the section's largest, so the order reads as a
 * ranking; the whole row opens the category.
 */
export function CategorySection({
  id,
  title,
  totalLabel,
  section,
  currency,
  locale,
  empty,
  onOpen,
}: Props) {
  const money = (p: number) => formatCurrency(p, currency, locale);
  const anyAmount = section.totalPaise > 0;

  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={id} className="font-display text-2xl tracking-tight text-(--text)">
          {title}
        </h2>
        {anyAmount ? (
          <p className="text-sm text-(--muted)">
            <span className="pb-num font-medium text-(--text)">{money(section.totalPaise)}</span>{" "}
            {totalLabel}
          </p>
        ) : null}
      </div>

      {section.rows.length === 0 ? (
        empty
      ) : (
        <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
          {section.rows.map(({ category: c, stat, amountPaise, share }, i) => (
            <li key={c.id}>
              <button
                type="button"
                data-list-row
                onClick={() => onOpen(c)}
                className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-(--surface-2)/60 focus-visible:relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)"
              >
                <CategoryIcon name={c.icon} color={c.color} />
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-sm font-medium text-(--text)">{c.name}</span>
                    {amountPaise > 0 ? (
                      <span className="pb-num shrink-0 text-sm font-medium text-(--text)">
                        {money(amountPaise)}
                      </span>
                    ) : null}
                  </span>
                  {anyAmount ? (
                    <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-(--surface-2)">
                      {share > 0 ? (
                        <span
                          className="pb-bar-grow block h-full rounded-full"
                          style={{
                            width: `${Math.max(share * 100, 2)}%`,
                            // The pastel, same hue, deepened per theme so the bar
                            // holds up on white and on the dark surface alike.
                            backgroundColor: `oklch(from ${c.color} calc(l + var(--category-bar-lift)) calc(c * var(--category-bar-chroma)) h)`,
                            animationDelay: `${Math.min(i, 8) * 40}ms`,
                          }}
                        />
                      ) : null}
                    </span>
                  ) : null}
                  <span className="text-xs text-(--muted)">{rowDetail(c.type, stat)}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-(--muted)" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
