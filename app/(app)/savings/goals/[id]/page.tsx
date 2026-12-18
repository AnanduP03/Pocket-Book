import { notFound } from "next/navigation";
import {
  getSavingsBalanceByGoal,
  listSavingsForGoal,
} from "@/db/repositories/savings";
import { getSettings } from "@/db/repositories/settings";
import { GoalDetailView } from "@/features/savings/components/GoalDetailView";
import { GoalEditButton } from "@/features/savings/components/GoalEditButton";
import { NavHeader } from "@/components/layout/BackLink";
import { formatCurrency } from "@/lib/format/money";
import { requireUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function GoalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const [settings, byGoal, entries] = await Promise.all([
    getSettings(user.id),
    getSavingsBalanceByGoal(user.id),
    listSavingsForGoal(user.id, id),
  ]);

  const goal = settings.savingsGoals.find((g) => g.id === id);
  if (!goal) notFound();

  const currentPaise = byGoal.get(id) ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="rise-in" style={{ animationDelay: "0ms" }}>
        <NavHeader
          back={{ href: "/savings/goals", label: "Goals" }}
          title={goal.name}
          description={`Target ${formatCurrency(goal.amountPaise, settings.defaultCurrency, settings.locale)} · ${Math.round(goal.sharePct)}% of month-end sweeps`}
          action={
            <GoalEditButton
              goal={goal}
              allGoals={settings.savingsGoals}
              currency={settings.defaultCurrency}
              locale={settings.locale}
              variant="outline"
              label="Edit"
            />
          }
        />
      </div>

      <GoalDetailView
        goal={goal}
        currentPaise={currentPaise}
        entries={entries}
        currency={settings.defaultCurrency}
        locale={settings.locale}
      />
    </div>
  );
}
