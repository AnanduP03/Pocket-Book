import {
  getSavingsBalance,
  getSavingsBalanceByGoal,
} from "@/db/repositories/savings";
import { getSettings } from "@/db/repositories/settings";
import { NavHeader } from "@/components/layout/BackLink";
import { GoalSummaryHeader } from "@/features/savings/components/GoalSummaryHeader";
import { GoalList } from "@/features/savings/components/GoalList";
import { GoalEditButton } from "@/features/savings/components/GoalEditButton";
import { requireUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function SavingsGoalsPage() {
  const user = await requireUser();
  const [settings, balance, byGoalMap] = await Promise.all([
    getSettings(user.id),
    getSavingsBalance(user.id),
    getSavingsBalanceByGoal(user.id),
  ]);

  const goals = settings.savingsGoals;
  const balanceByGoal: Record<string, number> = {};
  for (const [k, v] of byGoalMap) balanceByGoal[k ?? ""] = v;

  const totalTargetPaise = goals.reduce((s, g) => s + g.amountPaise, 0);
  const currency = settings.defaultCurrency;
  const locale = settings.locale;

  return (
    <div className="flex flex-col gap-6">
      <div className="rise-in" style={{ animationDelay: "0ms" }}>
        <NavHeader
          back={{ href: "/savings", label: "Savings" }}
          title="Goals"
          description="Name what you're saving for. Month-end sweeps split between goals by the share you set."
          action={
            <GoalEditButton
              goal={null}
              allGoals={goals}
              currency={currency}
              locale={locale}
              label="Add goal"
            />
          }
        />
      </div>

      <div className="rise-in" style={{ animationDelay: "60ms" }}>
        <GoalSummaryHeader
          reservePaise={balance}
          totalTargetPaise={totalTargetPaise}
          goalCount={goals.length}
          currency={currency}
          locale={locale}
        />
      </div>

      <div className="rise-in" style={{ animationDelay: "120ms" }}>
        <GoalList
          goals={goals}
          balanceByGoal={balanceByGoal}
          currency={currency}
          locale={locale}
          emptyAction={
            <GoalEditButton
              goal={null}
              allGoals={goals}
              currency={currency}
              locale={locale}
              label="Add your first goal"
            />
          }
        />
      </div>
    </div>
  );
}
