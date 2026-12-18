import { formatCurrency } from "@/lib/format/money";

type Props = {
  reservePaise: number;
  totalTargetPaise: number;
  goalCount: number;
  currency: string;
  locale: string;
};

/**
 * Overview header for the goals screen: the reserve balance, the combined
 * target across goals, and how many goals are active.
 */
export function GoalSummaryHeader({
  reservePaise,
  totalTargetPaise,
  goalCount,
  currency,
  locale,
}: Props) {
  return (
    <div className="grid grid-cols-3 gap-3 rounded-[var(--radius-card)] border border-(--border) bg-(--surface) p-4">
      <div className="flex flex-col gap-1">
        <p className="text-caption uppercase tracking-[0.18em] text-(--muted)">
          Reserve
        </p>
        <p className="font-display text-xl tabular-nums tracking-tight text-(--text) sm:text-2xl">
          {formatCurrency(reservePaise, currency, locale)}
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-caption uppercase tracking-[0.18em] text-(--muted)">
          Total target
        </p>
        <p className="tabular-nums text-base font-semibold text-(--text) sm:text-lg">
          {formatCurrency(totalTargetPaise, currency, locale)}
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-caption uppercase tracking-[0.18em] text-(--muted)">
          Active
        </p>
        <p className="tabular-nums text-base font-semibold text-(--text) sm:text-lg">
          {goalCount} {goalCount === 1 ? "goal" : "goals"}
        </p>
      </div>
    </div>
  );
}
