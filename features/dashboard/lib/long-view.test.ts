import { describe, expect, it } from "vitest";
import { savingsBalanceByMonth, yearOverYear } from "./long-view";

const utc = (y: number, m: number, d = 1) => new Date(Date.UTC(y, m - 1, d));

describe("savingsBalanceByMonth", () => {
  const today = utc(2026, 12, 22);
  it("is the running balance at each month end, and today for this month", () => {
    const pts = savingsBalanceByMonth(
      [
        { amountPaise: 1000, effectiveDate: utc(2026, 10, 31) },
        { amountPaise: -300, effectiveDate: utc(2026, 11, 1) },
        { amountPaise: 500, effectiveDate: utc(2026, 12, 22) },
        { amountPaise: 9999, effectiveDate: utc(2026, 12, 23) }, // future: ignored
        { amountPaise: 50, effectiveDate: utc(2024, 1, 1) }, // before the window: carried in
      ],
      today,
      3,
    );
    expect(pts).toEqual([
      { label: "Oct", balancePaise: 1050, partial: false },
      { label: "Nov", balancePaise: 750, partial: false },
      { label: "Dec", balancePaise: 1250, partial: true },
    ]);
  });
  it("labels months across a year boundary", () => {
    expect(savingsBalanceByMonth([], utc(2027, 1, 5), 3).map((p) => p.label)).toEqual([
      "Nov",
      "Dec",
      "Jan",
    ]);
  });
});

describe("yearOverYear", () => {
  const today = utc(2026, 3, 10);
  it("pairs months, leaves future months empty, sums year to date", () => {
    const r = yearOverYear(
      [
        { year: 2026, month: 0, totalPaise: 100 },
        { year: 2026, month: 2, totalPaise: 50 },
        { year: 2025, month: 0, totalPaise: 80 },
        { year: 2025, month: 0, totalPaise: 20 },
        { year: 2025, month: 11, totalPaise: 999 },
      ],
      today,
    );
    expect(r.points[0]).toEqual({ label: "Jan", thisYearPaise: 100, lastYearPaise: 100, partial: false });
    expect(r.points[1]).toEqual({ label: "Feb", thisYearPaise: 0, lastYearPaise: 0, partial: false });
    expect(r.points[2]!.partial).toBe(true);
    expect(r.points[3]!.thisYearPaise).toBeNull();
    expect(r.points[11]!.lastYearPaise).toBe(999);
    expect(r.thisYtdPaise).toBe(150);
    expect(r.lastYtdPaise).toBe(100);
    // Only January was logged in both years.
    expect(r.comparable).toEqual({ months: 1, thisPaise: 100, lastPaise: 100 });
  });
  it("leaves the unfinished month out of the like-for-like comparison", () => {
    const r = yearOverYear(
      [
        { year: 2026, month: 2, totalPaise: 50 },
        { year: 2025, month: 2, totalPaise: 500 },
      ],
      today,
    );
    expect(r.comparable).toEqual({ months: 0, thisPaise: 0, lastPaise: 0 });
  });
  it("has no last-year series for a new user", () => {
    const r = yearOverYear([{ year: 2026, month: 0, totalPaise: 1 }], today);
    expect(r.lastYtdPaise).toBeNull();
    expect(r.points.every((p) => p.lastYearPaise === null)).toBe(true);
  });
});
