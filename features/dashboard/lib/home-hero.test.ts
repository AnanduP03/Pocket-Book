import { describe, expect, it } from "vitest";
import { homeHero } from "./home-hero";

const base = {
  incomePaise: 8_500_000,
  fixedPaise: 3_840_000,
  variablePaise: 1_426_000,
  daysInMonth: 31,
  daysElapsed: 7,
};

describe("homeHero", () => {
  it("computes free cash and a per-day figure over the days left", () => {
    const h = homeHero(base);
    expect(h.freeCashPaise).toBe(3_234_000);
    expect(h.daysLeft).toBe(25); // 31 - 7 + 1, today included
    expect(h.safePerDayPaise).toBe(Math.floor(3_234_000 / 25));
    expect(h.state).toBe("ok");
  });

  it("never divides by less than one day", () => {
    const h = homeHero({ ...base, daysElapsed: 31 });
    expect(h.daysLeft).toBe(1);
    const past = homeHero({ ...base, daysElapsed: 40 });
    expect(past.daysLeft).toBe(1);
  });

  it("has no safe-to-spend figure once free cash is gone", () => {
    const h = homeHero({ ...base, variablePaise: 5_000_000 });
    expect(h.freeCashPaise).toBeLessThan(0);
    expect(h.safePerDayPaise).toBeNull();
    expect(h.state).toBe("over");
    expect(h.bar.freePct).toBe(0);
  });

  it("sizes the bar against spending when it exceeds income", () => {
    const h = homeHero({ ...base, variablePaise: 5_000_000 });
    const sum = h.bar.fixedPct + h.bar.spentPct + h.bar.freePct;
    expect(sum).toBeGreaterThan(99.8);
    expect(sum).toBeLessThan(100.2);
  });

  it("splits the bar into three parts that sum to ~100", () => {
    const h = homeHero(base);
    const sum = h.bar.fixedPct + h.bar.spentPct + h.bar.freePct;
    expect(sum).toBeGreaterThan(99.8);
    expect(sum).toBeLessThan(100.2);
  });

  it("flags a month with no income", () => {
    const h = homeHero({ ...base, incomePaise: 0 });
    expect(h.state).toBe("no-income");
  });

  it("handles an all-zero month", () => {
    const h = homeHero({
      incomePaise: 0,
      fixedPaise: 0,
      variablePaise: 0,
      daysInMonth: 30,
      daysElapsed: 1,
    });
    expect(h.bar).toEqual({ fixedPct: 0, spentPct: 0, freePct: 0 });
    expect(h.safePerDayPaise).toBeNull();
  });
});
