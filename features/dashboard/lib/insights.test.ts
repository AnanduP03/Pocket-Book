import { describe, expect, it } from "vitest";
import {
  generateInsights,
  normalizeNote,
  type InsightInput,
  type InsightMonth,
  type InsightSpend,
} from "./insights";

const R = (rupees: number) => rupees * 100;
const month = (
  label: string,
  variable: Record<string, number>,
  income = R(50_000),
  fixed = R(20_000),
): InsightMonth => ({
  label,
  incomePaise: income,
  fixedPaise: fixed,
  variablePaise: Object.values(variable).reduce((s, x) => s + x, 0),
  variableByCategory: variable,
});
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
let n = 0;
const spend = (date: Date, rupees: number, categoryId: string, note: string | null = null): InsightSpend => ({
  id: `s${n++}`,
  date,
  amountPaise: R(rupees),
  categoryId,
  note,
});

const names: Record<string, string> = { food: "Food", fun: "Fun", health: "Health" };
const base = (over: Partial<InsightInput>): InsightInput => ({
  months: [],
  daysElapsed: 15,
  daysInMonth: 30,
  spends: [],
  categoryName: (id) => names[id],
  billNames: [],
  format: (p) => `₹${Math.round(p / 100)}`,
  ...over,
});
const steady = (label: string) => month(label, { food: R(10_000), fun: R(2_000) });

describe("generateInsights: limited data", () => {
  it("asks for more history instead of guessing", () => {
    const res = generateInsights(base({ months: [steady("Nov"), month("Dec", { food: R(100) })] }));
    expect(res).toEqual({ status: "not-enough-data", monthsWithData: 1, needed: 2 });
  });

  it("empty months before the account began don't count as history", () => {
    const empty = month("Aug", {}, 0, 0);
    const res = generateInsights(base({ months: [empty, empty, steady("Nov"), month("Dec", {})] }));
    expect(res.status).toBe("not-enough-data");
  });

  it("returns nothing (not filler) when everything is ordinary", () => {
    const res = generateInsights(
      base({ months: [steady("Oct"), steady("Nov"), month("Dec", { food: R(5_000), fun: R(1_000) })] }),
    );
    expect(res).toEqual({ status: "ok", insights: [] });
  });
});

describe("pace", () => {
  it("flags spending well above the usual month, with the figures", () => {
    const res = generateInsights(
      base({ months: [steady("Oct"), steady("Nov"), month("Dec", { food: R(9_000) })] }),
    );
    if (res.status !== "ok") throw new Error("expected ok");
    const pace = res.insights.find((i) => i.kind === "pace")!;
    expect(pace.tone).toBe("warning");
    expect(pace.title).toContain("50% above");
    expect(pace.why).toContain("₹9000 in 15 days");
    expect(pace.why).toContain("₹18000");
  });

  it("stays quiet in the first week of the month", () => {
    const res = generateInsights(
      base({ daysElapsed: 3, months: [steady("Oct"), steady("Nov"), month("Dec", { food: R(9_000) })] }),
    );
    if (res.status !== "ok") throw new Error("expected ok");
    expect(res.insights.find((i) => i.kind === "pace")).toBeUndefined();
  });
});

describe("category", () => {
  it("flags a category already past its usual full month", () => {
    const res = generateInsights(
      base({ months: [steady("Oct"), steady("Nov"), month("Dec", { food: R(2_000), fun: R(4_000) })] }),
    );
    if (res.status !== "ok") throw new Error("expected ok");
    const fun = res.insights.find((i) => i.id === "category:fun")!;
    expect(fun.title).toBe("Fun is already 100% over a usual month");
    expect(fun.why).toContain("15 days to go");
  });

  it("ignores small absolute differences", () => {
    const res = generateInsights(
      base({
        months: [month("Oct", { fun: R(100) }), month("Nov", { fun: R(100) }), month("Dec", { fun: R(500) })],
      }),
    );
    if (res.status !== "ok") throw new Error("expected ok");
    expect(res.insights.some((i) => i.kind === "category")).toBe(false);
  });
});

describe("budgets", () => {
  const months = [steady("Oct"), steady("Nov"), month("Dec", { food: R(2_000), fun: R(4_000) })];
  const b = (over: Partial<NonNullable<InsightInput["budgets"]>[number]>) => ({
    categoryId: "fun",
    period: "month" as const,
    state: "over" as const,
    plannedPaise: R(3_000),
    spentPaise: R(4_000),
    remainingPaise: R(-1_000),
    elapsedRatio: 0.5,
    ...over,
  });

  it("says how far over a budget is, and replaces the vs-usual insight", () => {
    const res = generateInsights(base({ months, budgets: [b({})] }));
    if (res.status !== "ok") throw new Error("expected ok");
    const budget = res.insights.find((i) => i.id === "budget-fun")!;
    expect(budget.title).toBe("Fun is ₹1000 over this month's budget");
    expect(budget.href).toBe("/budgets");
    expect(res.insights.some((i) => i.id === "category:fun")).toBe(false);
  });

  it("warns ahead of time, and stays quiet for calm budgets", () => {
    const watch = generateInsights(
      base({
        months,
        budgets: [b({ state: "watch", spentPaise: R(2_400), remainingPaise: R(600) })],
      }),
    );
    if (watch.status !== "ok") throw new Error("expected ok");
    expect(watch.insights.find((i) => i.id === "budget-fun")!.why).toBe(
      "80% used with 50% of the month gone.",
    );
    const calm = generateInsights(base({ months, budgets: [b({ state: "under" })] }));
    if (calm.status !== "ok") throw new Error("expected ok");
    expect(calm.insights.some((i) => i.kind === "budget")).toBe(false);
  });
});

describe("savings rate and income", () => {
  it("reports a change in the share of income kept", () => {
    const months = [
      steady("Sep"),
      steady("Oct"),
      month("Nov", { food: R(25_000) }), // kept 10% vs 36%
      month("Dec", {}),
    ];
    const res = generateInsights(base({ months, daysElapsed: 3 }));
    if (res.status !== "ok") throw new Error("expected ok");
    const sr = res.insights.find((i) => i.kind === "savings-rate")!;
    expect(sr.tone).toBe("warning");
    expect(sr.title).toBe("You kept 10% of income in Nov, down from 36%");
  });

  it("notes an income change between months", () => {
    const months = [steady("Oct"), steady("Nov"), month("Dec", {}, R(60_000))];
    const res = generateInsights(base({ months, daysElapsed: 3 }));
    if (res.status !== "ok") throw new Error("expected ok");
    expect(res.insights.find((i) => i.kind === "income")!.title).toBe("Income rose to ₹60000 in Dec");
  });
});

describe("subscriptions", () => {
  const months = [steady("Sep"), steady("Oct"), steady("Nov"), month("Dec", {})];
  const monthly = [9, 10, 11, 12].map((m) => spend(utc(2026, m, 3), 649, "fun", `Netflix #${m}`));

  it("spots a steady monthly charge logged by hand", () => {
    const res = generateInsights(base({ months, daysElapsed: 3, spends: monthly }));
    if (res.status !== "ok") throw new Error("expected ok");
    const sub = res.insights.find((i) => i.kind === "subscription")!;
    expect(sub.title).toContain("Netflix");
    expect(sub.why).toContain("4 of the last 4 months at about ₹649");
  });

  it("doesn't suggest something that's already a bill", () => {
    const res = generateInsights(base({ months, daysElapsed: 3, spends: monthly, billNames: ["Netflix"] }));
    if (res.status !== "ok") throw new Error("expected ok");
    expect(res.insights.some((i) => i.kind === "subscription")).toBe(false);
  });

  it("ignores frequent or price-varying purchases", () => {
    const coffee = [9, 10, 11, 12].flatMap((m) => [
      spend(utc(2026, m, 3), 180, "food", "Coffee"),
      spend(utc(2026, m, 9), 180, "food", "Coffee"),
    ]);
    const res = generateInsights(base({ months, daysElapsed: 3, spends: coffee }));
    if (res.status !== "ok") throw new Error("expected ok");
    expect(res.insights.some((i) => i.kind === "subscription")).toBe(false);
  });
});

describe("unusual spends", () => {
  it("flags a spend far above the category's typical one this month", () => {
    const history = Array.from({ length: 8 }, (_, i) => spend(utc(2026, 10 + (i % 2), 5 + i), 400, "health"));
    const big = spend(utc(2026, 12, 20), 4_800, "health", "Dental");
    const res = generateInsights(
      base({ months: [steady("Oct"), steady("Nov"), month("Dec", {})], daysElapsed: 3, spends: [...history, big] }),
    );
    if (res.status !== "ok") throw new Error("expected ok");
    const u = res.insights.find((i) => i.kind === "unusual")!;
    expect(u.title).toBe("₹4800 on “Dental” is large for Health");
    expect(u.why).toContain("median of 9");
  });
});

describe("normalizeNote", () => {
  it("drops numbers and punctuation", () => {
    expect(normalizeNote("Swiggy order #4411!")).toBe("swiggy order");
  });
});

describe("isCategoryAboveUsual (shared by Insights and Home)", () => {
  it("needs both 30% over and ₹1,000 over a usual month", async () => {
    const { isCategoryAboveUsual } = await import("./insights");
    expect(isCategoryAboveUsual(13_000_00, 10_000_00)).toBe(true); // +30%, +₹3,000
    expect(isCategoryAboveUsual(11_500_00, 10_000_00)).toBe(false); // +15%: the old Home rule fired here
    expect(isCategoryAboveUsual(2_600_00, 2_000_00)).toBe(false); // +30% but only ₹600
    expect(isCategoryAboveUsual(5_000_00, 0)).toBe(false); // no usual to compare
  });
});
