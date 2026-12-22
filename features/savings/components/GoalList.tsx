import { type ReactNode } from "react";
import { Target } from "lucide-react";
import { GoalCard } from "./GoalCard";
import { EmptyState } from "@/components/ui/empty-state";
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
      <EmptyState
        icon={<Target />}
        title="No goals yet"
        description="Name what you're saving for: an emergency fund, a trip, a bike. Sweeps split between your goals automatically."
        action={emptyAction}
      />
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
