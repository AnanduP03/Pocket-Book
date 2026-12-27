import { cn } from "@/lib/utils";

/** Spent against the planned amount. Callers print the figures beside it. */
export function PlanBar({ spentPaise, plannedPaise, className }: { spentPaise: number; plannedPaise: number; className?: string }) {
  const over = spentPaise > plannedPaise;
  return (
    <span aria-hidden className={cn("block h-1.5 overflow-hidden rounded-full bg-(--surface-2)", className)}>
      <span
        className={cn("block h-full rounded-full", over ? "bg-(--danger)" : "bg-(--accent)")}
        style={{ width: `${Math.min(100, (spentPaise / plannedPaise) * 100)}%` }}
      />
    </span>
  );
}
