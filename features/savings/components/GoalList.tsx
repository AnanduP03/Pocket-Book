import { type ReactNode } from "react";
import { Target } from "lucide-react";
import { GoalCard } from "./GoalCard";
import type { PlainNamedSavingsGoal } from "@/db/repositories/settings";

type Props = {
  goals: PlainNamedSavingsGoal[];
  /** Per-goal saved balance, keyed by goal id. */
  balanceByGoal: Record<string, number>;
  currency: string;
  locale: string;
  /** Shown in the empty state, e.g. the Add button. */
  emptyAction?: ReactNode;
};

/** Vertically scrolling list of goal cards, with an empty state. */
export function GoalList({
  goals,
  balanceByGoal,
  currency,
  locale,
  emptyAction,
}: Props) {
  if (goals.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-dashed border-(--border) bg-(--surface) px-4 py-10 text-center">
        <span
          aria-hidden
          className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-(--accent)/30"
        >
          <Target className="h-5 w-5 text-(--text)" />
        </span>
        <p className="max-w-xs text-sm text-(--muted)">
          No goals yet. Name what you&apos;re saving for — an emergency fund, a
          trip, a bike — and sweeps split between them automatically.
        </p>
        {emptyAction}
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {goals.map((goal) => (
        <li key={goal.id}>
          <GoalCard
            goal={goal}
            currentPaise={balanceByGoal[goal.id] ?? 0}
            allGoals={goals}
            currency={currency}
            locale={locale}
          />
        </li>
      ))}
    </ul>
  );
}
