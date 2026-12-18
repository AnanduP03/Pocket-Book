import { describe, expect, it } from "vitest";
import {
  buildPendingSweep,
  buildShortfallHint,
  daysElapsedIn,
  incomeAsOf,
  monthWindowUtc,
  periodKeyOf,
  projectedFreeCash,
  validateSweepAllocations,
} from "./month-surplus";

const utc = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m - 1, d));

describe("monthWindowUtc", () => {
  it("builds a half-open window with period key and label", () => {
    const w = monthWindowUtc(utc(2026, 12, 18), -1);
    expect(w.start.toISOString()).toBe("2026-11-01T00:00:00.000Z");
    expect(w.nextStart.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(w.lastDay.toISOString()).toBe("2026-11-30T00:00:00.000Z");
    expect(w.daysInMonth).toBe(30);
    expect(w.periodKey).toBe("2026-11");
    expect(w.label).toBe("November 2026");
  });

  it("wraps the year", () => {
    expect(monthWindowUtc(utc(2027, 1, 3), -1).periodKey).toBe("2026-12");
    expect(periodKeyOf(utc(2028, 2, 29))).toBe("2028-02");
  });
});

describe("incomeAsOf", () => {
  const entries = [
    { amountPaise: 100, effectiveDate: utc(2026, 1, 1), createdAt: utc(2026, 1, 1) },
    { amountPaise: 200, effectiveDate: utc(2026, 6, 1), createdAt: utc(2026, 6, 1) },
    { amountPaise: 250, effectiveDate: utc(2026, 6, 1), createdAt: utc(2026, 6, 2) },
    { amountPaise: 300, effectiveDate: utc(2026, 12, 1), createdAt: utc(2026, 12, 1) },
  ];
  it("picks the latest entry strictly before the cutoff", () => {
    expect(incomeAsOf(entries, utc(2026, 6, 1))).toBe(100);
    expect(incomeAsOf(entries, utc(2026, 7, 1))).toBe(250);
    expect(incomeAsOf(entries, utc(2027, 1, 1))).toBe(300);
    expect(incomeAsOf(entries, utc(2025, 1, 1))).toBe(0);
  });
});

describe("sweep + shortfall", () => {
  const w = monthWindowUtc(utc(2026, 11, 1));
  it("offers a sweep only for a positive surplus not yet swept", () => {
    const figs = { incomePaise: 1000, fixedPaise: 300, variablePaise: 200 };
    expect(buildPendingSweep(w, figs, false)?.surplusPaise).toBe(500);
    expect(buildPendingSweep(w, figs, true)).toBeNull();
    expect(
      buildPendingSweep(w, { ...figs, variablePaise: 700 }, false),
    ).toBeNull();
  });

  it("projects free cash at the current daily pace", () => {
    const figs = { incomePaise: 3000, fixedPaise: 1000, variablePaise: 1000 };
    // 10 of 30 days → 100/day → 2000 more.
    expect(projectedFreeCash(figs, 10, 30)).toBe(-1000);
    expect(daysElapsedIn(w, utc(2026, 11, 10))).toBe(10);
    expect(daysElapsedIn(w, utc(2026, 12, 25))).toBe(30);
  });

  it("caps the coverable amount by the balance", () => {
    expect(buildShortfallHint(-1000, 400, false)).toEqual({
      shortfallPaise: 1000,
      balancePaise: 400,
      coverablePaise: 400,
    });
    expect(buildShortfallHint(-1000, 400, true)).toBeNull();
    expect(buildShortfallHint(10, 400, false)).toBeNull();
    expect(buildShortfallHint(-10, 0, false)).toBeNull();
  });
});

describe("validateSweepAllocations", () => {
  const goals = new Set(["goal-a", "6f1c2b9e-1111-4222-8333-444455556666"]);
  it("accepts a split that sums to the server surplus", () => {
    const r = validateSweepAllocations(
      [
        { goalId: "goal-a", goalName: "ignored", amountPaise: 300 },
        { goalId: "6f1c2b9e-1111-4222-8333-444455556666", amountPaise: 200 },
      ],
      500,
      goals,
    );
    expect(r).toEqual({
      ok: true,
      allocations: [
        { goalId: "goal-a", amountPaise: 300 },
        { goalId: "6f1c2b9e-1111-4222-8333-444455556666", amountPaise: 200 },
      ],
    });
  });

  it("treats a missing list as a single unallocated sweep", () => {
    expect(validateSweepAllocations(undefined, 500, goals)).toEqual({
      ok: true,
      allocations: [],
    });
  });

  it.each([
    ["wrong total", [{ goalId: "goal-a", amountPaise: 400 }]],
    ["unknown goal", [{ goalId: "goal-z", amountPaise: 500 }]],
    ["injection-y id", [{ goalId: { $ne: null }, amountPaise: 500 }]],
    ["non-integer", [{ goalId: "goal-a", amountPaise: 499.5 }]],
    ["negative", [{ goalId: "goal-a", amountPaise: -500 }]],
    [
      "duplicate goal",
      [
        { goalId: "goal-a", amountPaise: 250 },
        { goalId: "goal-a", amountPaise: 250 },
      ],
    ],
    ["not an array", { goalId: "goal-a", amountPaise: 500 }],
  ])("rejects %s", (_label, raw) => {
    expect(validateSweepAllocations(raw, 500, goals).ok).toBe(false);
  });
});
