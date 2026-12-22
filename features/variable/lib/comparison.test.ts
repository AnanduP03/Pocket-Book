import { describe, expect, it } from "vitest";
import { comparisonPhrase, rangeProgress } from "./comparison";

const d = (y: number, m: number, day: number) => new Date(Date.UTC(y, m - 1, day));
const iso = (x: Date | undefined) => x?.toISOString().slice(0, 10);

describe("rangeProgress", () => {
  it("compares a running month with the same days of last month", () => {
    const p = rangeProgress(d(2026, 12, 1), d(2026, 12, 31), d(2026, 12, 22));
    expect(p.elapsedDays).toBe(22);
    expect(p.running).toBe(true);
    expect(iso(p.comparison?.priorStart)).toBe("2026-11-01");
    expect(iso(p.comparison?.priorEnd)).toBe("2026-11-22");
    expect(p.comparison?.kind).toBe("month_to_date");
    expect(comparisonPhrase(p.comparison!)).toBe("this point last month");
  });

  it("clamps to the end of a shorter previous month", () => {
    const p = rangeProgress(d(2027, 3, 1), d(2027, 3, 31), d(2027, 3, 30));
    expect(iso(p.comparison?.priorStart)).toBe("2027-02-01");
    expect(iso(p.comparison?.priorEnd)).toBe("2027-02-28");
  });

  it("compares a finished month with the whole month before", () => {
    const p = rangeProgress(d(2026, 11, 1), d(2026, 11, 30), d(2026, 12, 22));
    expect(p.elapsedDays).toBe(30);
    expect(p.running).toBe(false);
    expect(iso(p.comparison?.priorStart)).toBe("2026-10-01");
    expect(iso(p.comparison?.priorEnd)).toBe("2026-10-31");
    expect(comparisonPhrase(p.comparison!)).toBe("the month before");
  });

  it("handles several whole months across a year", () => {
    const p = rangeProgress(d(2026, 1, 1), d(2026, 3, 31), d(2026, 12, 22));
    expect(iso(p.comparison?.priorStart)).toBe("2025-10-01");
    expect(iso(p.comparison?.priorEnd)).toBe("2025-12-31");
  });

  it("compares a custom range with the same number of days before", () => {
    const p = rangeProgress(d(2026, 11, 23), d(2026, 12, 22), d(2026, 12, 22));
    expect(p.elapsedDays).toBe(30);
    expect(iso(p.comparison?.priorStart)).toBe("2026-10-24");
    expect(iso(p.comparison?.priorEnd)).toBe("2026-11-22");
    expect(comparisonPhrase(p.comparison!)).toBe("the 30 days before");
  });

  it("only counts days so far in a custom range that runs past today", () => {
    const p = rangeProgress(d(2026, 12, 20), d(2026, 12, 29), d(2026, 12, 22));
    expect(p.elapsedDays).toBe(3);
    expect(iso(p.comparison?.priorStart)).toBe("2026-12-17");
    expect(iso(p.comparison?.priorEnd)).toBe("2026-12-19");
  });

  it("has nothing to compare before a range starts", () => {
    expect(rangeProgress(d(2027, 1, 1), d(2027, 1, 31), d(2026, 12, 22)).comparison).toBeNull();
  });

  it("on the 1st compares with the 1st of last month", () => {
    const p = rangeProgress(d(2026, 12, 1), d(2026, 12, 31), d(2026, 12, 1));
    expect(p.elapsedDays).toBe(1);
    expect(iso(p.comparison?.priorEnd)).toBe("2026-11-01");
  });
});
