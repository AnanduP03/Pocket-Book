import "server-only";
import { listBudgets } from "@/db/repositories/budgets";
import { listFixedShared } from "@/db/repositories/fixed";
import { hasAnyIncome } from "@/db/repositories/income";
import { getSettings } from "@/db/repositories/settings";
import { listVariable } from "@/db/repositories/variable";
import { requireUser } from "@/lib/auth/server";
import { onboardingSteps, shouldShowOnboarding, type OnboardingStep } from "./lib/steps";

/** The checklist, or null when it shouldn't show. Small per-user reads. */
export async function fetchOnboarding(): Promise<OnboardingStep[] | null> {
  const user = await requireUser();
  const settings = await getSettings(user.id);
  if (settings.onboardingDismissed) return null;
  const [income, bills, spends, budgets] = await Promise.all([
    hasAnyIncome(user.id),
    listFixedShared(user.id),
    listVariable(user.id, { limit: 1 }),
    listBudgets(user.id),
  ]);
  const steps = onboardingSteps({
    hasIncome: income,
    billCount: bills.length,
    spendCount: spends.length,
    budgetCount: budgets.filter((b) => b.amountPaise > 0).length,
  });
  return shouldShowOnboarding(steps, false) ? steps : null;
}
