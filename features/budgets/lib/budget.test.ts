import { describe, expect, it } from "vitest";
import {
  budgetFor,
  budgetHistory,
  budgetState,
  monthlyBudgetStatus,
  settleMonth,
  yearlyBudgetStatus,
  type BudgetEntry,
} from "./budget";

const utc = (y: number, m: number, d = 1) => new Date(Date.UTC(y, m - 1, d));
const entry = (over: Partial<BudgetEntry> = {}): BudgetEntry => ({
  effectiveFrom: utc(2026, 1),
  amountPaise: 10_000_00,
  period: "month",
  rollover: false,
  ...over,
});

describe("budgetFor", () => {
  const history = [
    entry({ effectiveFrom: utc(2026, 1), amountPaise: 8_000_00 }),
    entry({ effectiveFrom: utc(2026, 6), amountPaise: 10_000_00 }),
  ];
  it("uses the entry in force for that month, so edits don't rewrite the past", () => {
    expect(budgetFor(history, utc(2026, 3))!.amountPaise).toBe(8_000_00);
    expect(budgetFor(history, utc(2026, 6))!.amountPaise).toBe(10_000_00);
    expect(budgetFor(history, utc(2026, 12, 15))!.amountPaise).toBe(10_000_00);
  });
  it("is null before the first budget and after a removal", () => {
    expect(budgetFor(history, utc(2025, 12))).toBeNull();
    const removed = [...history, entry({ effectiveFrom: utc(2026, 9), amountPaise: 0 })];
    expect(budgetFor(removed, utc(2026, 10))).toBeNull();
    expect(budgetFor(removed, utc(2026, 8))!.amountPaise).toBe(10_000_00);
  });
  it("order of the history doesn't matter", () => {
    expect(budgetFor([...history].reverse(), utc(2026, 7))!.amountPaise).toBe(10_000_00);
  });
});

describe("budgetState", () => {
  it("is calm while spending tracks the calendar", () => {
    expect(budgetState(500, 1000, 0.5)).toBe("under");
  });
  it("watches when clearly ahead of the calendar or near the limit", () => {
    expect(budgetState(700, 1000, 0.5)).toBe("watch");
    expect(budgetState(950, 1000, 0.97)).toBe("watch");
  });
  it("is over only once spent exceeds planned", () => {
    expect(budgetState(1000, 1000, 0.5)).toBe("watch");
    expect(budgetState(1001, 1000, 0.5)).toBe("over");
  });
  it("handles a zero plan (fully eaten by carry)", () => {
    expect(budgetState(0, 0, 0.5)).toBe("under");
    expect(budgetState(1, 0, 0.5)).toBe("over");
  });
});

describe("monthlyBudgetStatus", () => {
  it("separates planned, spent and remaining", () => {
    const s = monthlyBudgetStatus({ entry: entry(), spentPaise: 4_000_00, daysElapsed: 15, daysInMonth: 30 });
    expect(s).toMatchObject({
      plannedPaise: 10_000_00,
      spentPaise: 4_000_00,
      remainingPaise: 6_000_00,
      carryPaise: 0,
      usedRatio: 0.4,
      elapsedRatio: 0.5,
      state: "under",
    });
  });
  it("goes negative remaining when over", () => {
    const s = monthlyBudgetStatus({ entry: entry(), spentPaise: 12_500_00, daysElapsed: 20, daysInMonth: 30 });
    expect(s.remainingPaise).toBe(-2_500_00);
    expect(s.state).toBe("over");
  });
  it("rolls last month's unspent amount in", () => {
    const s = monthlyBudgetStatus({
      entry: entry({ rollover: true }),
      spentPaise: 0,
      previous: { entry: entry(), spentPaise: 7_000_00 },
      daysElapsed: 1,
      daysInMonth: 30,
    });
    expect(s.carryPaise).toBe(3_000_00);
    expect(s.plannedPaise).toBe(13_000_00);
  });
  it("rolls an overspend in as a reduction, never below zero planned", () => {
    const s = monthlyBudgetStatus({
      entry: entry({ rollover: true }),
      spentPaise: 0,
      previous: { entry: entry(), spentPaise: 25_000_00 },
      daysElapsed: 1,
      daysInMonth: 30,
    });
    expect(s.carryPaise).toBe(-15_000_00);
    expect(s.plannedPaise).toBe(0);
  });
  it("no carry without rollover, or when last month had no budget", () => {
    expect(
      monthlyBudgetStatus({ entry: entry(), spentPaise: 0, previous: { entry: entry(), spentPaise: 0 }, daysElapsed: 1, daysInMonth: 30 }).carryPaise,
    ).toBe(0);
    expect(
      monthlyBudgetStatus({ entry: entry({ rollover: true }), spentPaise: 0, previous: { entry: null, spentPaise: 500 }, daysElapsed: 1, daysInMonth: 30 }).carryPaise,
    ).toBe(0);
  });
});

describe("yearlyBudgetStatus", () => {
  it("compares year-to-date spend with the share of the year gone", () => {
    const s = yearlyBudgetStatus({
      entry: entry({ period: "year", amountPaise: 60_000_00 }),
      spentPaise: 45_000_00,
      dayOfYear: 182,
      daysInYear: 365,
    });
    expect(s.remainingPaise).toBe(15_000_00);
    expect(s.state).toBe("watch"); // 75 % used at ~50 % of the year
  });
});

describe("budgetHistory", () => {
  it("compares each month with the budget it had", () => {
    const h = budgetHistory(
      [entry({ amountPaise: 1000 }), entry({ effectiveFrom: utc(2026, 3), amountPaise: 2000 })],
      [
        { label: "Feb", start: utc(2026, 2), spentPaise: 1500 },
        { label: "Mar", start: utc(2026, 3), spentPaise: 1500 },
      ],
    );
    expect(h).toEqual([
      { label: "Feb", budgetPaise: 1000, spentPaise: 1500, over: true },
      { label: "Mar", budgetPaise: 2000, spentPaise: 1500, over: false },
    ]);
  });
});

describe("settleMonth", () => {
  it("shares cover by size and keeps the month's net exact", () => {
    const r = settleMonth([
      { categoryId: "a", budgetPaise: 1000, spentPaise: 0 },
      { categoryId: "b", budgetPaise: 333, spentPaise: 0 },
      { categoryId: "c", budgetPaise: 0, spentPaise: 1001 },
    ]);
    const sum = [...r.values()].reduce((s, v) => s + v, 0);
    expect(sum).toBe(1333 - 1001);
    expect(r.get("c")).toBe(0);
    expect(r.get("a")! + r.get("b")!).toBe(332);
    expect(r.get("a")!).toBeGreaterThan(r.get("b")!);
  });
});
