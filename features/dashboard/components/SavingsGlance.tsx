import Link from "next/link";
import { formatCurrency } from "@/lib/format/money";
import type { PlainNamedSavingsGoal } from "@/db/repositories/settings";

type Props = {
  currency: string;
  locale: string;
  balancePaise: number;
  thisMonthDeltaPaise: number;
  goals: PlainNamedSavingsGoal[];
  balanceByGoal: Record<string, number>;
};

/** One compact savings line: balance, this month's movement, and progress
 *  on the first goal. Everything else lives under Money → Savings. */
export function SavingsGlance({
  currency,
  locale,
  balancePaise,
  thisMonthDeltaPaise,
  goals,
  balanceByGoal,
}: Props) {
  const goal = goals[0];
  const goalPct =
    goal && goal.amountPaise > 0
      ? Math.max(
          0,
          Math.min(100, Math.round(((balanceByGoal[goal.id] ?? 0) / goal.amountPaise) * 100)),
        )
      : null;

  return (
    <Link
      href="/savings"
      data-padding="lg"
      className="pb-card flex flex-col gap-2 rounded-[var(--radius-card)] border border-(--border) bg-(--surface) p-5 transition-colors hover:bg-(--surface-2)/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-(--muted)">Savings</span>
        <span className="pb-amount text-xl font-semibold pb-num text-(--text)">
          {formatCurrency(balancePaise, currency, locale)}
        </span>
      </div>
      {thisMonthDeltaPaise !== 0 ? (
        <p className="pb-amount text-sm pb-num text-(--muted)">
          {thisMonthDeltaPaise > 0 ? "+" : "−"}
          {formatCurrency(Math.abs(thisMonthDeltaPaise), currency, locale)} this month
        </p>
      ) : null}
      {goal && goalPct !== null ? (
        <div className="flex flex-col gap-1.5 pt-1">
          <div className="flex justify-between text-sm text-(--muted)">
            <span className="truncate">{goal.name}</span>
            <span className="pb-num">{goalPct}%</span>
          </div>
          <div className="h-2 rounded-full bg-(--surface-2)">
            <div
              className="h-2 rounded-full bg-(--success)"
              style={{ width: `${goalPct}%` }}
            />
          </div>
        </div>
      ) : null}
    </Link>
  );
}
