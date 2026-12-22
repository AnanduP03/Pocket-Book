/**
 * First-run checklist. Each step is "done" when the data says so, so
 * progress is saved by using the app and resumes on any device. Pure.
 */

export type OnboardingFacts = {
  hasIncome: boolean;
  billCount: number;
  spendCount: number;
  budgetCount: number;
};

export type OnboardingStep = {
  id: "income" | "bills" | "spend" | "budget";
  title: string;
  why: string;
  done: boolean;
  optional: boolean;
  /** Where the step happens; "quick-log" opens the log sheet. */
  action: { label: string; href: string } | { label: string; quickLog: true };
};

export function onboardingSteps(f: OnboardingFacts): OnboardingStep[] {
  return [
    {
      id: "income",
      title: "Add your monthly income",
      why: "Free cash is income minus what's promised and spent, so it starts here.",
      done: f.hasIncome,
      optional: false,
      action: { label: "Add income", href: "/income" },
    },
    {
      id: "bills",
      title: "Add your regular bills",
      why: "Rent, EMIs, subscriptions: money already promised each month.",
      done: f.billCount > 0,
      optional: false,
      action: { label: "Add a bill", href: "/fixed?new=1" },
    },
    {
      id: "spend",
      title: "Log something you spent",
      why: "Everyday spending is what Pocketbook helps you keep an eye on.",
      done: f.spendCount > 0,
      optional: false,
      action: { label: "Log an expense", quickLog: true },
    },
    {
      id: "budget",
      title: "Set a budget (optional)",
      why: "A monthly limit for a category like Food, with a gentle warning.",
      done: f.budgetCount > 0,
      optional: true,
      action: { label: "Set a budget", href: "/budgets" },
    },
  ];
}

/** Show the checklist until the required steps are done (or it's skipped). */
export function shouldShowOnboarding(steps: OnboardingStep[], dismissed: boolean): boolean {
  if (dismissed) return false;
  return steps.some((s) => !s.optional && !s.done);
}
