import { describe, expect, it } from "vitest";
import { cashFlowModel, formatRate, savingsRate } from "./cash-flow";
import type { MonthlyTotal } from "../queries";

const m = (
  label: string,
  incomePaise: number,
  fixedPaise: number,
  variablePaise: number,
): MonthlyTotal => ({
  label,
  year: 2026,
  month: 0,
  incomePaise,
  fixedPaise,
  variablePaise,
  freeCashPaise: incomePaise - fixedPaise - variablePaise,
});

describe("savingsRate", () => {
  it("is free cash over income", () => {
    expect(savingsRate(25_000, 100_000)).toBe(0.25);
    expect(savingsRate(-5_000, 100_000)).toBe(-0.05);
  });
  it("is null without income", () => {
    expect(savingsRate(0, 0)).toBeNull();
    expect(savingsRate(-100, 0)).toBeNull();
  });
});

describe("cashFlowModel", () => {
  const totals = [
    m("Jul", 0, 0, 0), // before the account had income
    m("Aug", 100_000, 50_000, 30_000), // 20%
    m("Sep", 100_000, 50_000, 40_000), // 10%
    m("Oct", 100_000, 50_000, 60_000), // -10%
    m("Nov", 100_000, 50_000, 20_000), // 30%
    m("Dec", 100_000, 50_000, 10_000), // so far
  ];

  it("marks only the current month partial and keeps month-so-far free", () => {
    const model = cashFlowModel(totals, 15_000);
    expect(model.months.map((x) => x.partial)).toEqual([
      false, false, false, false, false, true,
    ]);
    expect(model.months[5]!.freePaise).toBe(40_000);
  });

  it("uses the projection for this month and full months for the rest", () => {
    const model = cashFlowModel(totals, 15_000);
    expect(model.projectedRate).toBe(0.15);
    expect(model.lastMonthRate).toBe(0.3);
    // Jul has no income and is skipped: (20 + 10 − 10 + 30) / 4
    expect(model.averageRate).toBeCloseTo(0.125);
  });

  it("copes with an empty series", () => {
    expect(cashFlowModel([], 0)).toEqual({
      months: [],
      averageMonths: 0,
      projectedRate: null,
      lastMonthRate: null,
      averageRate: null,
    });
  });
});

describe("formatRate", () => {
  it("rounds to whole percent", () => {
    expect(formatRate(0.184, "en-IN")).toBe("18%");
    expect(formatRate(-0.04, "en-IN")).toBe("-4%");
  });
});
