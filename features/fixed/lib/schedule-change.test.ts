import { describe, expect, it } from "vitest";
import type { Rule } from "./billing";
import { reconcileScheduleChange, ruleChanged } from "./schedule-change";

const utc = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m - 1, d));
const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

const monthly = (start: Date, endDate: Date | null = null): Rule => ({
  startDate: start,
  intervalValue: 1,
  intervalUnit: "month",
  endDate,
});

describe("ruleChanged", () => {
  it("ignores time-of-day noise", () => {
    const a = monthly(utc(2026, 1, 5));
    const b = monthly(new Date(Date.UTC(2026, 0, 5, 12)));
    expect(ruleChanged(a, b)).toBe(false);
    expect(ruleChanged(a, monthly(utc(2026, 1, 6)))).toBe(true);
  });
});

describe("reconcileScheduleChange", () => {
  it("keeps skips that are still renewals", () => {
    const res = reconcileScheduleChange({
      oldRule: monthly(utc(2026, 1, 5)),
      newRule: { ...monthly(utc(2026, 1, 5)), endDate: utc(2027, 1, 1) },
      skippedCycles: [utc(2026, 8, 5)],
      lastPaidDate: null,
      today: utc(2026, 6, 10),
    });
    expect(res.skippedCycles.map(iso)).toEqual(["2026-08-05"]);
  });

  it("re-maps live skips onto the new cycle containing them", () => {
    const res = reconcileScheduleChange({
      oldRule: monthly(utc(2026, 1, 5)),
      newRule: monthly(utc(2026, 1, 10)),
      skippedCycles: [utc(2026, 8, 5)],
      lastPaidDate: null,
      today: utc(2026, 6, 10),
    });
    // Aug 5 sits inside the new Jul 10 – Aug 9 cycle.
    expect(res.skippedCycles.map(iso)).toEqual(["2026-07-10"]);
  });

  it("drops past skips that no longer align", () => {
    const res = reconcileScheduleChange({
      oldRule: monthly(utc(2026, 1, 5)),
      newRule: monthly(utc(2026, 1, 10)),
      skippedCycles: [utc(2026, 2, 5)],
      lastPaidDate: null,
      today: utc(2026, 6, 10),
    });
    expect(res.skippedCycles).toEqual([]);
  });

  it("dedupes skips that collapse onto the same new cycle", () => {
    const res = reconcileScheduleChange({
      oldRule: { ...monthly(utc(2026, 1, 5)), intervalUnit: "week" },
      newRule: monthly(utc(2026, 1, 5)),
      skippedCycles: [utc(2026, 7, 9), utc(2026, 7, 16)],
      lastPaidDate: null,
      today: utc(2026, 6, 10),
    });
    expect(res.skippedCycles.map(iso)).toEqual(["2026-07-05"]);
  });

  it("clears lastPaidDate before the new start and clamps after a new end", () => {
    const moved = reconcileScheduleChange({
      oldRule: monthly(utc(2026, 1, 5)),
      newRule: monthly(utc(2026, 7, 1)),
      skippedCycles: [],
      lastPaidDate: utc(2026, 6, 5),
      today: utc(2026, 6, 10),
    });
    expect(moved.lastPaidDate).toBeNull();

    const ended = reconcileScheduleChange({
      oldRule: monthly(utc(2026, 1, 5)),
      newRule: monthly(utc(2026, 1, 5), utc(2026, 6, 1)),
      skippedCycles: [],
      lastPaidDate: utc(2026, 6, 5),
      today: utc(2026, 6, 10),
    });
    expect(iso(ended.lastPaidDate)).toBe("2026-06-01");
  });
});
