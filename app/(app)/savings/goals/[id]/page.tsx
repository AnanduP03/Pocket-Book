import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import {
  getSavingsBalanceByGoal,
  listSavingsForGoal,
} from "@/db/repositories/savings";
import { getSettings } from "@/db/repositories/settings";
import { GoalDetailView } from "@/features/savings/components/GoalDetailView";
import { GoalEditButton } from "@/features/savings/components/GoalEditButton";
import { PageHeader } from "@/components/layout/PageHeader";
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
        <Link
          href="/savings/goals"
          transitionTypes={["nav-back"]}
          className="-ml-2 mb-3 inline-flex h-11 items-center gap-0.5 rounded-[var(--radius-input)] px-2 text-sm font-medium text-(--accent) transition-colors hover:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          Goals
        </Link>
        <PageHeader
          eyebrow="Goal"
          title={goal.name}
          description={`Target ${goal.amountPaise.toLocaleString(settings.locale)} paise · share ${Math.round(goal.sharePct)}% of sweeps`}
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
