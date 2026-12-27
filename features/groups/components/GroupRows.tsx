import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { formatCurrency } from "@/lib/format/money";
import type { GroupRow } from "../queries";
import { datesLabel, phaseLabel } from "../lib/labels";
import { PlanBar } from "./PlanBar";

/** Groups as a list of links, each with its total so far. */
export function GroupRows({ rows, currency, locale, today }: { rows: GroupRow[]; currency: string; locale: string; today: Date }) {
  const money = (p: number) => formatCurrency(p, currency, locale);
  return (
    <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
      {rows.map(({ group, phase, totalPaise, count, perDayPaise }) => {
        const detail = [
          phaseLabel(phase, group, today),
          // "Day 3 of 8" already says when; the dates are on its page.
          phase === "running" ? null : datesLabel(group, locale, today),
          perDayPaise ? `${money(perDayPaise)} a day` : null,
        ].filter(Boolean);
        return (
          <li key={group.id}>
            <Link
              href={`/groups/${group.id}`}
              className="flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-(--surface-2)/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-sm font-medium text-(--text)">{group.name}</span>
                  <span className="pb-amount pb-num shrink-0 text-sm font-semibold text-(--text)">{money(totalPaise)}</span>
                </span>
                <span className="flex items-baseline justify-between gap-3 text-xs text-(--muted)">
                  <span>
                    {detail.length > 0
                      ? detail.join(", ")
                      : count === 0
                        ? "Nothing in it yet"
                        : `${count} ${count === 1 ? "expense" : "expenses"}`}
                  </span>
                  {group.plannedPaise ? (
                    <span className="pb-amount pb-num shrink-0">of {money(group.plannedPaise)}</span>
                  ) : null}
                </span>
                {group.plannedPaise ? (
                  <PlanBar spentPaise={totalPaise} plannedPaise={group.plannedPaise} className="mt-1" />
                ) : null}
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-(--muted)" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
