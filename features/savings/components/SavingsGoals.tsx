"use client";

import Link from "next/link";
import { ChevronRight, Target } from "lucide-react";
import { SectionLabel } from "@/components/layout/SectionLabel";
import { formatCurrency } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import { GoalEditButton } from "./GoalEditButton";
import { progressPct } from "./GoalProgress";
import { goalPlan } from "../lib/goal-plan";
import type { PlainNamedSavingsGoal } from "@/db/repositories/settings";

type Props = {
  goals: PlainNamedSavingsGoal[];
  /** Saved per goal, keyed by goal id. */
  balanceByGoal: Record<string, number>;
  currency: string;
  locale: string;
};

/**
 * The goals, shown in full on Savings: name, progress, and what each still
 * needs a month to land on time. Tapping one opens its detail.
 */
export function SavingsGoals({ goals, balanceByGoal, currency, locale }: Props) {
  const money = (p: number) => formatCurrency(p, currency, locale);
  const today = new Date();
  const showShares = goals.length > 1;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <SectionLabel>Goals</SectionLabel>
        </div>
        {goals.length > 0 ? (
          <GoalEditButton
            goal={null}
            allGoals={goals}
            currency={currency}
            locale={locale}
            variant="ghost"
            size="sm"
            label="Add goal"
          />
        ) : null}
      </div>

      {goals.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-card border border-(--border) bg-(--surface) p-4 sm:flex-row sm:items-center">
          <span
            aria-hidden
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-input bg-(--accent)/30"
          >
            <Target className="h-4 w-4 text-(--text)" />
          </span>
          <p className="min-w-0 flex-1 text-sm text-(--muted)">
            Name what you&apos;re saving for, like an emergency fund or a trip. When you move a month&apos;s
            leftover here, it&apos;s split between your goals.
          </p>
          <GoalEditButton
            goal={null}
            allGoals={goals}
            currency={currency}
            locale={locale}
            variant="outline"
            label="Add a goal"
          />
        </div>
      ) : (
        <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
          {goals.map((g) => {
            const saved = balanceByGoal[g.id] ?? 0;
            const pct = progressPct(saved, g.amountPaise);
            const target = new Date(g.targetDate);
            const targetLabel = target.toLocaleDateString(locale, {
              month: "short",
              year: "numeric",
              timeZone: "UTC",
            });
            const plan = goalPlan(saved, g.amountPaise, target, today);
            const planLine =
              plan.kind === "reached"
                ? "Reached"
                : plan.kind === "overdue"
                  ? `${money(plan.remainingPaise)} to go · target was ${targetLabel}`
                  : `${money(plan.perMonthPaise)} a month to reach it by ${targetLabel}`;
            return (
              <li key={g.id}>
                <Link
                  href={`/savings/goals/${g.id}`}
                  className="flex items-center gap-3 px-4 py-4 transition-colors hover:bg-(--surface-2)/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="truncate text-sm font-semibold text-(--text)">{g.name}</p>
                      <p className="shrink-0 pb-num text-sm text-(--text)">
                        {money(saved)}
                        <span className="text-(--muted)"> of {money(g.amountPaise)}</span>
                      </p>
                    </div>
                    <div
                      className="h-1.5 w-full overflow-hidden rounded-full bg-(--surface-2)"
                      role="progressbar"
                      aria-label={`${g.name} progress`}
                      aria-valuenow={Math.floor(pct)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className={cn(
                          "pb-bar h-full rounded-full",
                          plan.kind === "reached" ? "bg-(--success)" : "bg-(--accent)",
                        )}
                        style={{ width: `${pct}%` }}
                        aria-hidden
                      />
                    </div>
                    <p
                      className={cn(
                        "text-xs",
                        plan.kind === "reached"
                          ? "text-(--success-text)"
                          : plan.kind === "overdue"
                            ? "text-(--warning-text)"
                            : "text-(--muted)",
                      )}
                    >
                      {planLine}
                      {showShares ? ` · gets ${Math.round(g.sharePct)}% of each sweep` : null}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-(--muted)" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
