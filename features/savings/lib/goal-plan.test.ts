import { describe, expect, it } from "vitest";
import { goalPlan } from "./goal-plan";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);

describe("goalPlan", () => {
  it("is reached once saved meets the target", () => {
    expect(goalPlan(100_000, 100_000, d("2027-07-01"), d("2026-12-23"))).toEqual({ kind: "reached" });
    expect(goalPlan(120_000, 100_000, d("2027-07-01"), d("2026-12-23"))).toEqual({ kind: "reached" });
  });

  it("splits what's left over the months up to and including the target month", () => {
    // Dec 2026 → Jul 2027 is 8 months counting both ends.
    const plan = goalPlan(0, 10_000_000, d("2027-07-15"), d("2026-12-23"));
    expect(plan).toEqual({
      kind: "on_track",
      remainingPaise: 10_000_000,
      perMonthPaise: 1_250_000,
      monthsLeft: 8,
    });
  });

  it("leaves one month when the target is this month", () => {
    const plan = goalPlan(4_000, 10_000, d("2026-12-31"), d("2026-12-23"));
    expect(plan).toMatchObject({ kind: "on_track", perMonthPaise: 6_000, monthsLeft: 1 });
  });

  it("rounds the monthly amount up so following it reaches the target", () => {
    const plan = goalPlan(0, 100, d("2027-02-01"), d("2026-12-01"));
    expect(plan).toMatchObject({ kind: "on_track", perMonthPaise: 34, monthsLeft: 3 });
  });

  it("is overdue once the target month has passed", () => {
    expect(goalPlan(2_000, 10_000, d("2026-11-30"), d("2026-12-01"))).toEqual({
      kind: "overdue",
      remainingPaise: 8_000,
    });
  });
});
