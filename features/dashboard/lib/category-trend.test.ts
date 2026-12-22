import { describe, expect, it } from "vitest";
import { activeMonths, computeBreakdown } from "./category-trend";

const cats = new Map([
  ["food", { name: "Food", color: "#f00", type: "Variable" as const }],
  ["rent", { name: "Rent", color: "#0f0", type: "Fixed" as const }],
]);
const month = (v: Record<string, number>, f: Record<string, number> = {}) => ({
  variableByCategory: new Map(Object.entries(v)),
  fixedByCategory: new Map(Object.entries(f)),
});

describe("activeMonths", () => {
  it("drops months with no spending of any kind", () => {
    const months = [month({}), month({}, { rent: 100 }), month({ food: 5 })];
    expect(activeMonths(months)).toHaveLength(2);
  });
});

describe("computeBreakdown", () => {
  it("compares to the average of the trailing months", () => {
    const [row] = computeBreakdown(
      new Map([["food", 300]]),
      [new Map([["food", 100]]), new Map([["food", 200]])],
      cats,
      "Variable",
    );
    expect(row).toMatchObject({ paise: 300, avgPaise: 150, deltaPaise: 150, deltaPct: 100 });
  });

  it("a trailing month without the category counts as zero for it", () => {
    const [row] = computeBreakdown(
      new Map([["food", 200]]),
      [new Map([["rent", 1]]), new Map([["food", 200]])],
      cats,
      "Variable",
    );
    expect(row!.avgPaise).toBe(100);
  });

  it("no history means no comparison, not +infinity", () => {
    const [row] = computeBreakdown(new Map([["food", 200]]), [], cats, "Variable");
    expect(row).toMatchObject({ avgPaise: 0, deltaPct: null });
  });

  it("filters by type, drops zero rows and sorts by amount", () => {
    const rows = computeBreakdown(
      new Map([["food", 10], ["rent", 99], ["gone", 50]]),
      [],
      cats,
      "Variable",
    );
    expect(rows.map((r) => r.categoryId)).toEqual(["food"]);
  });
});
