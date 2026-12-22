import { describe, expect, it } from "vitest";
import { buildReport, reportToCsv, type ReportMonth } from "./report";

const m = (month: number, over: Partial<ReportMonth> = {}): ReportMonth => ({
  label: `M${month}`,
  year: 2026,
  month,
  partial: false,
  incomePaise: 50_000_00,
  fixedPaise: 20_000_00,
  variablePaise: 10_000_00,
  variableByCategory: { food: 6_000_00, fun: 4_000_00 },
  fixedByCategory: { rent: 20_000_00 },
  ...over,
});
const cats = [
  { id: "food", name: "Food", type: "Variable" as const },
  { id: "fun", name: "Fun", type: "Variable" as const },
  { id: "rent", name: "Rent", type: "Fixed" as const },
];

describe("buildReport", () => {
  it("totals equal the sum of the months, and free cash is income − bills − spending", () => {
    const r = buildReport({ months: [m(0), m(1, { variablePaise: 12_000_00, variableByCategory: { food: 12_000_00 } })], categories: cats });
    expect(r.totals).toEqual({
      incomePaise: 100_000_00,
      fixedPaise: 40_000_00,
      variablePaise: 22_000_00,
      freeCashPaise: 38_000_00,
      savingsRate: 0.38,
    });
    expect(r.months.map((x) => x.freeCashPaise)).toEqual([20_000_00, 18_000_00]);
  });

  it("category totals add up to all outgoings and shares to 1", () => {
    const r = buildReport({ months: [m(0), m(1)], categories: cats });
    const total = r.categories.reduce((s, c) => s + c.totalPaise, 0);
    expect(total).toBe(r.totals.fixedPaise + r.totals.variablePaise);
    expect(r.categories.reduce((s, c) => s + c.share, 0)).toBeCloseTo(1);
    expect(r.categories[0]).toMatchObject({ name: "Rent", type: "Fixed", monthlyAveragePaise: 20_000_00 });
  });

  it("keeps spend in deleted categories, labelled", () => {
    const r = buildReport({ months: [m(0, { variableByCategory: { gone: 10_000_00 } })], categories: cats });
    expect(r.categories.find((c) => c.id === "gone")?.name).toBe("Deleted category");
  });

  it("budget performance uses the budget each month had", () => {
    const r = buildReport({
      months: [m(0), m(1)],
      categories: cats,
      budgets: new Map([
        [
          "food",
          [
            { effectiveFrom: new Date(Date.UTC(2026, 0, 1)), amountPaise: 5_000_00, period: "month" as const, rollover: false },
            { effectiveFrom: new Date(Date.UTC(2026, 1, 1)), amountPaise: 7_000_00, period: "month" as const, rollover: false },
          ],
        ],
      ]),
    });
    expect(r.budgets).toEqual([
      { categoryId: "food", name: "Food", budgetedPaise: 12_000_00, spentPaise: 12_000_00, monthsBudgeted: 2, monthsOver: 1 },
    ]);
  });

  it("has no savings rate without income", () => {
    expect(buildReport({ months: [m(0, { incomePaise: 0 })], categories: cats }).totals.savingsRate).toBeNull();
  });
});

describe("reportToCsv", () => {
  it("heads with period, currency and generation time, and ends the months with a total", () => {
    const csv = reportToCsv(buildReport({ months: [m(0, { partial: true })], categories: cats }), {
      currency: "INR",
      generatedAt: new Date("2026-12-22T10:00:00Z"),
      from: "2026-01",
      to: "2026-01",
    });
    expect(csv).toContain("Period,2026-01 to 2026-01");
    expect(csv).toContain("Currency,INR");
    expect(csv).toContain("Generated,2026-12-22T10:00:00.000Z");
    expect(csv).toContain("M0 (in progress),50000.00,20000.00,10000.00,20000.00");
    expect(csv).toContain("Total,50000.00,20000.00,10000.00,20000.00");
    expect(csv).toContain("Rent,Bills,20000.00,66.7,20000.00");
  });
});
