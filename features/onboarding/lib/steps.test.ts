import { describe, expect, it } from "vitest";
import { onboardingSteps, shouldShowOnboarding } from "./steps";

const none = { hasIncome: false, billCount: 0, spendCount: 0, budgetCount: 0 };

describe("onboarding", () => {
  it("starts with every step open, budgets optional", () => {
    const s = onboardingSteps(none);
    expect(s.map((x) => [x.id, x.done, x.optional])).toEqual([
      ["income", false, false],
      ["bills", false, false],
      ["spend", false, false],
      ["budget", false, true],
    ]);
    expect(shouldShowOnboarding(s, false)).toBe(true);
  });

  it("resumes from the data: done steps stay done", () => {
    const s = onboardingSteps({ ...none, hasIncome: true, billCount: 2 });
    expect(s.filter((x) => x.done).map((x) => x.id)).toEqual(["income", "bills"]);
    expect(shouldShowOnboarding(s, false)).toBe(true);
  });

  it("hides once the required steps are done, even without a budget", () => {
    const s = onboardingSteps({ hasIncome: true, billCount: 1, spendCount: 1, budgetCount: 0 });
    expect(shouldShowOnboarding(s, false)).toBe(false);
  });

  it("can be skipped at any point", () => {
    expect(shouldShowOnboarding(onboardingSteps(none), true)).toBe(false);
  });
});
