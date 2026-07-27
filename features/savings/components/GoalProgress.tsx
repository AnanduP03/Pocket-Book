import { formatCurrency } from "@/lib/format/money";
import { cn } from "@/lib/utils";

type Props = {
  currentPaise: number;
  targetPaise: number;
  currency: string;
  locale: string;
  /** Hide the saved/target + percent caption, leaving just the bar. */
  barOnly?: boolean;
  className?: string;
};

/** Clamp progress to 0–100 for the bar; guards divide-by-zero. */
export function progressPct(currentPaise: number, targetPaise: number): number {
  if (targetPaise <= 0) return 0;
  return Math.min(100, Math.max(0, (currentPaise / targetPaise) * 100));
}

/**
 * Shared goal progress: a filled bar plus a "saved / target · N%" caption.
 * Reused by the goal cards, the detail screen, and the editor.
 */
export function GoalProgress({
  currentPaise,
  targetPaise,
  currency,
  locale,
  barOnly,
  className,
}: Props) {
  const pct = progressPct(currentPaise, targetPaise);
  const funded = currentPaise >= targetPaise && targetPaise > 0;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-(--surface-2)"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-700",
            funded ? "bg-(--success)" : "bg-(--accent)",
          )}
          style={{ width: `${pct}%` }}
          aria-hidden
        />
      </div>
      {barOnly ? null : (
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="tabular-nums text-(--muted)">
            {formatCurrency(currentPaise, currency, locale)}
            <span className="text-(--muted)/70">
              {" / "}
              {formatCurrency(targetPaise, currency, locale)}
            </span>
          </span>
          <span className="tabular-nums font-medium text-(--text)">
            {Math.round(pct)}%
          </span>
        </div>
      )}
    </div>
  );
}
