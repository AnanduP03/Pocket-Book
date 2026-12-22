import { describe, expect, it } from "vitest";
import {
  fixedSpendForMonth,
  paymentCycleKey,
  type FixedLike,
  type PaymentLike,
} from "./fixed-spend";

const utc = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m - 1, d));

const rent: FixedLike = {
  id: "rent",
  categoryId: "home",
  amountPaise: 20_000_00,
  isActive: true,
  startDate: utc(2026, 1, 5),
  intervalValue: 1,
  intervalUnit: "month",
  endDate: null,
  skippedCycles: [],
};

const pay = (
  amountPaise: number,
  paidDate: Date,
  cycleStart: Date | null,
  fixedExpenseId = "rent",
): PaymentLike => ({ fixedExpenseId, amountPaise, paidDate, cycleStart });

describe("fixedSpendForMonth", () => {
  it("past months use actual payment amounts, not the current price", () => {
    const repriced = { ...rent, amountPaise: 25_000_00 };
    const res = fixedSpendForMonth({
      monthStart: utc(2026, 3, 1),
      nextMonthStart: utc(2026, 4, 1),
      today: utc(2026, 6, 10),
      fixedItems: [repriced],
      payments: [pay(20_000_00, utc(2026, 3, 6), utc(2026, 3, 5))],
    });
    expect(res.totalPaise).toBe(20_000_00);
    expect(res.projectedPaise).toBe(0);
    expect(res.byCategory.get("home")).toBe(20_000_00);
  });

  it("pausing an expense keeps its past payments in history", () => {
    const paused = { ...rent, isActive: false };
    const res = fixedSpendForMonth({
      monthStart: utc(2026, 3, 1),
      nextMonthStart: utc(2026, 4, 1),
      today: utc(2026, 6, 10),
      fixedItems: [paused],
      payments: [pay(20_000_00, utc(2026, 3, 6), utc(2026, 3, 5))],
    });
    expect(res.totalPaise).toBe(20_000_00);
  });

  it("unpaid past cycles are not invented", () => {
    const res = fixedSpendForMonth({
      monthStart: utc(2026, 3, 1),
      nextMonthStart: utc(2026, 4, 1),
      today: utc(2026, 6, 10),
      fixedItems: [rent],
      payments: [],
    });
    expect(res.totalPaise).toBe(0);
  });

  it("current month: paid cycle counts actual, unpaid future cycles projected", () => {
    const weekly: FixedLike = {
      ...rent,
      id: "gym",
      categoryId: "health",
      amountPaise: 500_00,
      startDate: utc(2026, 6, 1),
      intervalUnit: "week",
    };
    const res = fixedSpendForMonth({
      monthStart: utc(2026, 6, 1),
      nextMonthStart: utc(2026, 7, 1),
      today: utc(2026, 6, 10),
      fixedItems: [rent, weekly],
      payments: [
        pay(19_000_00, utc(2026, 6, 5), utc(2026, 6, 5)),
        pay(450_00, utc(2026, 6, 1), utc(2026, 6, 1), "gym"),
      ],
    });
    // rent paid 19k (actual); gym paid 450 for Jun 1, projected Jun 8/15/22/29.
    expect(res.paidPaise).toBe(19_000_00 + 450_00);
    expect(res.projectedPaise).toBe(4 * 500_00);
    expect(res.byCategory.get("health")).toBe(450_00 + 4 * 500_00);
  });

  it("skipped cycles are not projected", () => {
    const res = fixedSpendForMonth({
      monthStart: utc(2026, 7, 1),
      nextMonthStart: utc(2026, 8, 1),
      today: utc(2026, 6, 10),
      fixedItems: [{ ...rent, skippedCycles: [utc(2026, 7, 5)] }],
      payments: [],
    });
    expect(res.totalPaise).toBe(0);
  });

  it("a payment within its cycle's month counts in that month", () => {
    const res = fixedSpendForMonth({
      monthStart: utc(2026, 5, 1),
      nextMonthStart: utc(2026, 6, 1),
      today: utc(2026, 6, 10),
      fixedItems: [rent],
      payments: [pay(20_000_00, utc(2026, 5, 7), utc(2026, 5, 5))],
    });
    expect(res.totalPaise).toBe(20_000_00);
  });

  it("a payment made in a later month counts in the month it was paid", () => {
    // May's rent paid on 2 June: the money left in June, where it was
    // already carried as arrears from 1 June.
    const may = { monthStart: utc(2026, 5, 1), nextMonthStart: utc(2026, 6, 1) };
    const june = { monthStart: utc(2026, 6, 1), nextMonthStart: utc(2026, 7, 1) };
    const payments = [pay(20_000_00, utc(2026, 6, 2), utc(2026, 5, 5))];
    const paidRent = { ...rent, lastPaidDate: utc(2026, 6, 2) };
    expect(fixedSpendForMonth({ ...may, today: utc(2026, 6, 10), fixedItems: [paidRent], payments }).totalPaise).toBe(0);
    expect(fixedSpendForMonth({ ...june, today: utc(2026, 6, 3), fixedItems: [paidRent], payments }).paidPaise).toBe(20_000_00);
  });

  it("paying an overdue bill leaves this month's total unchanged", () => {
    const ins: FixedLike = {
      id: "ins",
      categoryId: "insurance",
      amountPaise: 8_000_00,
      isActive: true,
      startDate: utc(2026, 1, 15),
      intervalValue: 3,
      intervalUnit: "month",
      endDate: null,
      skippedCycles: [],
      lastPaidDate: utc(2026, 7, 16),
    };
    const dec = { monthStart: utc(2026, 12, 1), nextMonthStart: utc(2027, 1, 1), today: utc(2026, 12, 22) };
    const oct = { monthStart: utc(2026, 10, 1), nextMonthStart: utc(2026, 11, 1), today: utc(2026, 12, 22) };
    const before = fixedSpendForMonth({ ...dec, fixedItems: [ins], payments: [] });
    const payments = [pay(8_000_00, utc(2026, 12, 22), utc(2026, 10, 15), "ins")];
    const paidIns = { ...ins, lastPaidDate: utc(2026, 12, 22) };
    const after = fixedSpendForMonth({ ...dec, fixedItems: [paidIns], payments });
    expect(after.totalPaise).toBe(before.totalPaise);
    expect(fixedSpendForMonth({ ...oct, fixedItems: [paidIns], payments }).totalPaise).toBe(
      fixedSpendForMonth({ ...oct, fixedItems: [ins], payments: [] }).totalPaise,
    );
  });

  it("legacy payments without cycleStart derive the cycle from paidDate", () => {
    expect(paymentCycleKey(pay(1, utc(2026, 6, 2), null), rent)).toBe(
      "rent:2026-05-05",
    );
  });

  describe("arrears", () => {
    const quarterly: FixedLike = {
      id: "ins",
      categoryId: "insurance",
      amountPaise: 8_000_00,
      isActive: true,
      startDate: utc(2026, 1, 15),
      intervalValue: 3,
      intervalUnit: "month",
      endDate: null,
      skippedCycles: [],
      // Paid the July cycle, not the October one.
      lastPaidDate: utc(2026, 7, 16),
    };
    const dec = { monthStart: utc(2026, 12, 1), nextMonthStart: utc(2027, 1, 1) };

    it("an overdue cycle from an earlier month is carried by the current month", () => {
      const res = fixedSpendForMonth({ ...dec, today: utc(2026, 12, 22), fixedItems: [quarterly], payments: [] });
      expect(res.arrearsPaise).toBe(8_000_00);
      expect(res.projectedPaise).toBe(0);
      expect(res.totalPaise).toBe(8_000_00);
      expect(res.byCategory.get("insurance")).toBe(8_000_00);
    });

    it("is not counted once that cycle is paid", () => {
      const paid = { ...quarterly, lastPaidDate: utc(2026, 12, 20) };
      const res = fixedSpendForMonth({ ...dec, today: utc(2026, 12, 22), fixedItems: [paid], payments: [] });
      expect(res.arrearsPaise).toBe(0);
    });

    it("is not counted in past or future months", () => {
      for (const m of [
        { monthStart: utc(2026, 11, 1), nextMonthStart: utc(2026, 12, 1) },
        { monthStart: utc(2027, 1, 1), nextMonthStart: utc(2027, 2, 1) },
      ]) {
        const res = fixedSpendForMonth({ ...m, today: utc(2026, 12, 22), fixedItems: [quarterly], payments: [] });
        expect(res.arrearsPaise).toBe(0);
      }
    });

    it("an overdue cycle inside this month is projected, not double-counted", () => {
      const monthly = { ...rent, lastPaidDate: utc(2026, 11, 6) }; // Dec 5 unpaid
      const res = fixedSpendForMonth({ ...dec, today: utc(2026, 12, 22), fixedItems: [monthly], payments: [] });
      expect(res.projectedPaise).toBe(20_000_00);
      expect(res.arrearsPaise).toBe(0);
    });

    it("skips paused bills and callers that don't pass lastPaidDate", () => {
      const { lastPaidDate: _omit, ...noDate } = quarterly;
      void _omit;
      const res = fixedSpendForMonth({
        ...dec,
        today: utc(2026, 12, 22),
        fixedItems: [{ ...quarterly, id: "p", isActive: false }, { ...noDate, id: "n" }],
        payments: [],
      });
      expect(res.arrearsPaise).toBe(0);
    });
  });
});
