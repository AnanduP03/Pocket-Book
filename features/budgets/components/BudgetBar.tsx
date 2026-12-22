import { cn } from "@/lib/utils";
import type { BudgetState } from "../lib/budget";

const FILL: Record<BudgetState, string> = {
  under: "bg-(--success)",
  watch: "bg-(--warning)",
  over: "bg-(--danger)",
};

/**
 * Spent against planned, with a tick where an even pace would be today.
 * Colour is never the only signal: callers print the figures beside it.
 */
export function BudgetBar({
  usedRatio,
  elapsedRatio,
  state,
  className,
}: {
  usedRatio: number | null;
  elapsedRatio: number;
  state: BudgetState;
  className?: string;
}) {
  const used = Math.max(0, Math.min(1, usedRatio ?? (state === "over" ? 1 : 0)));
  return (
    <div aria-hidden className={cn("relative h-2 rounded-full bg-(--surface-2)", className)}>
      <div
        className={cn("pb-bar h-2 rounded-full", FILL[state])}
        style={{ width: `${used * 100}%` }}
      />
      {elapsedRatio > 0 && elapsedRatio < 1 ? (
        <span
          className="absolute -top-0.5 h-3 w-0.5 rounded-full bg-(--text)/40"
          style={{ left: `calc(${elapsedRatio * 100}% - 1px)` }}
        />
      ) : null}
    </div>
  );
}

/** "₹2,400 left" / "₹600 over" / "On track", in words that don't alarm. */
export function budgetCaption(
  remainingPaise: number,
  state: BudgetState,
  money: (p: number) => string,
): string {
  if (state === "over") return `${money(-remainingPaise)} over`;
  return `${money(remainingPaise)} left`;
}
