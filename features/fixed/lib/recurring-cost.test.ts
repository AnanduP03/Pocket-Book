import { describe, expect, it } from "vitest";
import { recurringCost } from "./recurring-cost";

const utc = (y: number, m: number, d = 1) => new Date(Date.UTC(y, m - 1, d));
const bill = (over: Partial<Parameters<typeof recurringCost>[0][number]> = {}) => ({
  startDate: utc(2026, 1, 31),
  intervalValue: 1,
  intervalUnit: "month" as const,
  endDate: null,
  isActive: true,
  amountPaise: 1000_00,
  ...over,
});

describe("recurringCost", () => {
  const today = utc(2026, 12, 22);
  it("annualises each schedule", () => {
    const c = recurringCost(
      [
        bill(),
        bill({ intervalUnit: "year", amountPaise: 12_000_00 }),
        bill({ intervalUnit: "week", intervalValue: 2, amountPaise: 100_00 }),
        bill({ intervalUnit: "month", intervalValue: 3, amountPaise: 3000_00 }),
      ],
      today,
    );
    // 12k + 12k + 26 × 100 + 4 × 3k
    expect(c.yearlyPaise).toBe((12_000 + 12_000 + 2_600 + 12_000) * 100);
    expect(c.monthlyPaise).toBe(Math.round(c.yearlyPaise / 12));
    expect(c.activeCount).toBe(4);
  });
  it("leaves out paused and ended bills", () => {
    const c = recurringCost(
      [bill({ isActive: false }), bill({ endDate: utc(2026, 11, 30) }), bill()],
      today,
    );
    expect(c).toEqual({ yearlyPaise: 12_000_00, monthlyPaise: 1000_00, activeCount: 1 });
  });
  it("a bill ending within the year counts only the payments left", () => {
    // Monthly on the 31st (clamped), ending 31 Mar 2027: 31 Dec, 31 Jan, 28 Feb, 31 Mar.
    const c = recurringCost([bill({ endDate: utc(2027, 3, 31) })], today);
    expect(c.yearlyPaise).toBe(4 * 1000_00);
    // Ending 1 Jan: only 31 Dec is left.
    expect(recurringCost([bill({ endDate: utc(2027, 1, 1) })], today).yearlyPaise).toBe(1000_00);
  });
  it("an end date later today still counts (inclusive)", () => {
    expect(recurringCost([bill({ endDate: today })], today).activeCount).toBe(1);
  });
});
