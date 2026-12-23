import { describe, expect, it } from "vitest";
import { buildBudgetOverview, type MonthTotal } from "./overview";
import type { BudgetEntry } from "./budget";

const utc = (y: number, m: number, d = 1) => new Date(Date.UTC(y, m - 1, d));
const e = (over: Partial<BudgetEntry> = {}): BudgetEntry => ({
  effectiveFrom: utc(2026, 1),
  amountPaise: 1000,
  period: "month",
  rollover: false,
  ...over,
});
const t = (y: number, m1: number, categoryId: string, totalPaise: number): MonthTotal => ({
  year: y,
  month: m1 - 1,
  categoryId,
  totalPaise,
});

describe("buildBudgetOverview", () => {
  const today = utc(2026, 12, 15);

  it("reports this month against the budget, with last month for comparison", () => {
    const o = buildBudgetOverview({
      entriesByCategory: new Map([["food", [e()]]]),
      totals: [t(2026, 12, "food", 400), t(2026, 11, "food", 900)],
      today,
    });
    expect(o.rows).toHaveLength(1);
    expect(o.rows[0]!.status).toMatchObject({ spentPaise: 400, remainingPaise: 600 });
    expect(o.rows[0]!.previousSpentPaise).toBe(900);
    expect(o.monthly).toEqual({ plannedPaise: 1000, spentPaise: 400, remainingPaise: 600 });
  });

  it("skips categories whose budget was removed, and lists over budgets first", () => {
    const o = buildBudgetOverview({
      entriesByCategory: new Map([
        ["gone", [e(), e({ effectiveFrom: utc(2026, 12), amountPaise: 0 })]],
        ["ok", [e()]],
        ["over", [e({ amountPaise: 100 })]],
      ]),
      totals: [t(2026, 12, "ok", 100), t(2026, 12, "over", 500)],
      today,
    });
    expect(o.rows.map((r) => r.categoryId)).toEqual(["over", "ok"]);
  });

  it("rolls over across a year boundary", () => {
    const o = buildBudgetOverview({
      entriesByCategory: new Map([["food", [e({ rollover: true, effectiveFrom: utc(2025, 1) })]]]),
      totals: [t(2026, 12, "food", 600)],
      today: utc(2027, 1, 5),
    });
    expect(o.rows[0]!.status.carryPaise).toBe(400);
  });

  it("yearly budgets sum the year so far and compare with last year to date", () => {
    const o = buildBudgetOverview({
      entriesByCategory: new Map([["travel", [e({ period: "year", amountPaise: 12_000 })]]]),
      totals: [
        t(2026, 3, "travel", 5000),
        t(2026, 12, "travel", 1000),
        t(2025, 6, "travel", 2000),
      ],
      today,
    });
    const r = o.rows[0]!;
    expect(r.status.spentPaise).toBe(6000);
    expect(r.previousSpentPaise).toBe(2000);
    expect(o.monthly.plannedPaise).toBe(0);
  });

  it("history uses the budget each past month had", () => {
    const o = buildBudgetOverview({
      entriesByCategory: new Map([
        ["food", [e({ effectiveFrom: utc(2026, 10), amountPaise: 500 }), e({ effectiveFrom: utc(2026, 12) })]],
      ]),
      totals: [t(2026, 10, "food", 700), t(2026, 11, "food", 300)],
      today,
    });
    expect(o.rows[0]!.history).toEqual([
      { label: "Oct", budgetPaise: 500, spentPaise: 700, over: true },
      { label: "Nov", budgetPaise: 500, spentPaise: 300, over: false },
    ]);
  });
});

describe("carry-over is settled across budgets", () => {
  const today = utc(2026, 12, 15);
  const food = e({ amountPaise: 7_500_00, rollover: true });
  const life = e({ amountPaise: 2_000_00, rollover: true });
  const carry = (o: ReturnType<typeof buildBudgetOverview>, id: string) =>
    o.rows.find((r) => r.categoryId === id)!.status.carryPaise;

  it("unused budget covers another category's overspend before it carries", () => {
    const o = buildBudgetOverview({
      entriesByCategory: new Map([["food", [food]], ["life", [life]]]),
      totals: [t(2026, 11, "food", 10_000_00)],
      today,
    });
    // ₹9,500 budgeted, ₹10,000 spent: the month is ₹500 over.
    expect(carry(o, "life")).toBe(0);
    expect(carry(o, "food")).toBe(-500_00);
  });

  it("an overspend without rollover still uses up the other budget's leftover", () => {
    const o = buildBudgetOverview({
      entriesByCategory: new Map([["food", [e({ amountPaise: 7_500_00 })]], ["life", [life]]]),
      totals: [t(2026, 11, "food", 10_000_00)],
      today,
    });
    expect(carry(o, "life")).toBe(0);
  });

  it("only the part not needed for cover carries", () => {
    const o = buildBudgetOverview({
      entriesByCategory: new Map([["food", [food]], ["life", [life]]]),
      totals: [t(2026, 11, "food", 8_000_00)],
      today,
    });
    expect(carry(o, "life")).toBe(1_500_00);
    expect(carry(o, "food")).toBe(0);
  });

  it("leaves carries alone when nothing ran over", () => {
    const o = buildBudgetOverview({
      entriesByCategory: new Map([["food", [food]], ["life", [life]]]),
      totals: [t(2026, 11, "food", 7_000_00), t(2026, 11, "life", 500_00)],
      today,
    });
    expect(carry(o, "food")).toBe(500_00);
    expect(carry(o, "life")).toBe(1_500_00);
  });
});
