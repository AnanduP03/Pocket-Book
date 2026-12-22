import { describe, it, expect } from "vitest";
import { thisMonthSummary } from "./this-month-summary";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import type { PlainPayment } from "@/db/repositories/payments";

const utc = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m - 1, d));

function fixed(overrides: Partial<PlainFixedExpense> = {}): PlainFixedExpense {
  return {
    id: overrides.id ?? "f1",
    name: overrides.name ?? "Bill",
    amountPaise: 1000,
    categoryId: "c1",
    isActive: true,
    isAutoDebit: false,
    startDate: utc(2026, 1, 1),
    intervalValue: 1,
    intervalUnit: "month",
    endDate: null,
    lastPaidDate: null,
    skippedCycles: [],
    note: null,
    createdAt: utc(2026, 1, 1),
    updatedAt: utc(2026, 1, 1),
    ...overrides,
  };
}

function payment(overrides: Partial<PlainPayment> = {}): PlainPayment {
  return {
    id: overrides.id ?? "p1",
    fixedExpenseId: overrides.fixedExpenseId ?? "f1",
    paidDate: utc(2026, 6, 5),
    cycleStart: null,
    amountPaise: 1000,
    note: null,
    usedThisCycle: null,
    createdAt: utc(2026, 6, 5),
    updatedAt: utc(2026, 6, 5),
    ...overrides,
  };
}

const now = utc(2026, 6, 22);

describe("thisMonthSummary", () => {
  it("returns zeros when no items", () => {
    const r = thisMonthSummary([], [], now);
    expect(r).toEqual({
      duePaise: 0,
      paidPaise: 0,
      remainingPaise: 0,
      arrearsPaise: 0,
      overdueCount: 0,
    });
  });

  it("counts a monthly bill as one renewal due in the month", () => {
    const f = fixed({ id: "a", amountPaise: 5000, startDate: utc(2026, 1, 1) });
    const r = thisMonthSummary([f], [], now);
    expect(r.duePaise).toBe(5000);
  });

  it("ignores inactive bills", () => {
    const f = fixed({ id: "a", amountPaise: 5000, isActive: false });
    const r = thisMonthSummary([f], [], now);
    expect(r.duePaise).toBe(0);
  });

  it("excludes skipped cycles from due", () => {
    const f = fixed({
      id: "a",
      amountPaise: 5000,
      startDate: utc(2026, 1, 1),
      skippedCycles: [utc(2026, 6, 1)],
    });
    const r = thisMonthSummary([f], [], now);
    expect(r.duePaise).toBe(0);
  });

  it("sums payments for this month's cycles", () => {
    const f = fixed({ id: "a", amountPaise: 5000, startDate: utc(2026, 1, 1) });
    const p = payment({ fixedExpenseId: "a", paidDate: utc(2026, 6, 5), amountPaise: 5000 });
    const r = thisMonthSummary([f], [p], now);
    expect(r.paidPaise).toBe(5000);
  });

  it("ignores payments for earlier cycles", () => {
    const f = fixed({ id: "a", amountPaise: 5000, startDate: utc(2026, 1, 1) });
    const p = payment({ fixedExpenseId: "a", paidDate: utc(2026, 5, 15), amountPaise: 5000 });
    const r = thisMonthSummary([f], [p], now);
    expect(r.paidPaise).toBe(0);
  });

  // Spec change (calc audit, item 6): a payment settles its cycle at the
  // amount actually paid, as everywhere else in the app. The old
  // "due − sum of payments dated this month" mixed bases: a payment made
  // this month for last month's cycle reduced this month's remaining.
  it("a payment settles its cycle at the amount actually paid", () => {
    const f = fixed({ id: "a", amountPaise: 5000, startDate: utc(2026, 1, 1) });
    const r = thisMonthSummary([f], [], now);
    expect(r.remainingPaise).toBe(5000);
    const r2 = thisMonthSummary([f], [payment({ fixedExpenseId: "a", amountPaise: 3000 })], now);
    expect(r2).toMatchObject({ duePaise: 3000, paidPaise: 3000, remainingPaise: 0 });
    const r3 = thisMonthSummary([f], [payment({ fixedExpenseId: "a", amountPaise: 9000 })], now);
    expect(r3).toMatchObject({ duePaise: 9000, paidPaise: 9000, remainingPaise: 0 });
  });

  it("a late payment for last month's cycle counts as money out this month, not as paying this month's bill", () => {
    const f = fixed({ id: "a", amountPaise: 5000, startDate: utc(2026, 1, 1) });
    const late = payment({
      fixedExpenseId: "a",
      paidDate: utc(2026, 6, 3),
      cycleStart: utc(2026, 5, 1),
    });
    const r = thisMonthSummary([f], [late], now);
    // May's payment (₹10) left in June; June's own ₹50 is still to pay.
    expect(r).toMatchObject({ duePaise: 6000, paidPaise: 1000, remainingPaise: 5000 });
  });

  it("carries an overdue cycle from an earlier month as arrears", () => {
    const quarterly = fixed({
      id: "q",
      amountPaise: 5000,
      intervalValue: 3,
      lastPaidDate: utc(2026, 1, 2), // Jan paid, Apr cycle unpaid
    });
    const r = thisMonthSummary([quarterly], [], now);
    expect(r).toMatchObject({ arrearsPaise: 5000, remainingPaise: 5000, overdueCount: 1 });
  });

  it("uses the month of the user's day, not the UTC clock", () => {
    // 1 July in the user's zone, while UTC may still be 30 June.
    const f = fixed({ id: "a", amountPaise: 5000, startDate: utc(2026, 1, 15), lastPaidDate: utc(2026, 6, 15) });
    const r = thisMonthSummary([f], [], utc(2026, 7, 1));
    expect(r.duePaise).toBe(5000); // the 15 July cycle
  });

  it("counts overdue items via deriveStatus", () => {
    const overdueA = fixed({ id: "a", startDate: utc(2026, 1, 1), lastPaidDate: null });
    const paidB = fixed({ id: "b", startDate: utc(2026, 1, 1), lastPaidDate: utc(2026, 6, 1) });
    const r = thisMonthSummary([overdueA, paidB], [], now);
    expect(r.overdueCount).toBe(1);
  });

  it("handles a quarterly bill in a non-renewal month (zero due)", () => {
    const f = fixed({
      id: "a",
      amountPaise: 5000,
      startDate: utc(2026, 1, 1),
      intervalUnit: "month",
      intervalValue: 3,
      lastPaidDate: utc(2026, 4, 2), // April cycle paid: nothing in arrears
    });
    // June is not a quarter renewal (Jan, Apr, Jul). Renewals = 0.
    const r = thisMonthSummary([f], [], now);
    expect(r.duePaise).toBe(0);
  });
});
