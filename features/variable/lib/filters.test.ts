import { describe, expect, it } from "vitest";
import {
  DEFAULT_SORT,
  activeFilterCount,
  describeRange,
  monthBounds,
  periodLabel,
  presetBounds,
  shiftMonth,
  type VariableFiltersState,
} from "./filters";

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const today = utc(2026, 12, 22);

describe("describeRange", () => {
  it("recognises whole calendar months, current or not", () => {
    const dec = monthBounds(2026, 11);
    expect(describeRange(dec.start, dec.end, today)).toEqual({ kind: "month", year: 2026, month: 11 });
    const feb = monthBounds(2025, 1);
    expect(feb.end).toEqual(utc(2025, 2, 28));
    expect(describeRange(feb.start, feb.end, today)).toEqual({ kind: "month", year: 2025, month: 1 });
  });
  it("recognises presets relative to today", () => {
    const b = presetBounds("last-30", today);
    // 30 days counting today: 23 Nov – 22 Dec.
    expect(b.start).toEqual(utc(2026, 11, 23));
    const days = (x: { start: Date | null; end: Date | null }) =>
      Math.round((x.end!.getTime() - x.start!.getTime()) / 86_400_000) + 1;
    expect(days(b)).toBe(30);
    expect(days(presetBounds("last-90", today))).toBe(90);
    expect(describeRange(b.start, b.end, today)).toEqual({ kind: "preset", id: "last-30" });
    expect(describeRange(null, null, today)).toEqual({ kind: "preset", id: "all" });
    const y = presetBounds("this-year", today);
    expect(describeRange(y.start, y.end, today)).toEqual({ kind: "preset", id: "this-year" });
  });
  it("falls back to custom", () => {
    expect(describeRange(utc(2026, 12, 3), utc(2026, 12, 18), today)).toEqual({ kind: "custom" });
    expect(describeRange(utc(2026, 12, 3), null, today)).toEqual({ kind: "custom" });
  });
});

describe("shiftMonth", () => {
  it("crosses year boundaries both ways", () => {
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
    expect(shiftMonth(2026, 5, -18)).toEqual({ year: 2024, month: 11 });
  });
});

describe("periodLabel", () => {
  it("names months, adding the year only when it differs", () => {
    const dec = monthBounds(2026, 11);
    expect(periodLabel({ kind: "month", year: 2026, month: 11 }, dec.start, dec.end, today, "en-IN")).toBe("December");
    const nov = monthBounds(2025, 10);
    expect(periodLabel({ kind: "month", year: 2025, month: 10 }, nov.start, nov.end, today, "en-IN")).toBe(
      "November 2025",
    );
  });
  it("names presets and custom spans", () => {
    expect(periodLabel({ kind: "preset", id: "last-90" }, null, null, today, "en-IN")).toBe("Last 90 days");
    expect(periodLabel({ kind: "custom" }, utc(2026, 12, 3), utc(2026, 12, 18), today, "en-IN")).toBe(
      "3 Dec – 18 Dec",
    );
    expect(periodLabel({ kind: "custom" }, utc(2026, 12, 3), null, today, "en-IN")).toBe("From 3 Dec");
  });
});

describe("activeFilterCount", () => {
  const base: VariableFiltersState = {
    start: null,
    end: null,
    categoryIds: [],
    groupId: null,
    text: "",
    sort: DEFAULT_SORT,
    minAmountPaise: null,
    maxAmountPaise: null,
  };
  it("counts categories, an amount range and a non-default sort", () => {
    expect(activeFilterCount(base)).toBe(0);
    expect(activeFilterCount({ ...base, categoryIds: ["a", "b"], minAmountPaise: 100, maxAmountPaise: 500 })).toBe(3);
    expect(activeFilterCount({ ...base, sort: "amount-desc", text: "tea" })).toBe(1);
  });
});
