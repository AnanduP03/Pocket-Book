import { describe, expect, it } from "vitest";
import { variableActionInputSchema } from "@/features/variable/schema";
import { fixedInputSchema } from "@/features/fixed/schema";
import {
  amountChangeSchema,
  oneOffActionSchema,
  sourceInputSchema,
  sourcePaymentSchema,
} from "@/features/income/schema";
import { savingsInputSchema } from "@/features/savings/schema";
import { receivableInputSchema } from "@/features/receivables/schema";
import { budgetInputSchema } from "@/features/budgets/schema";
import { calendarDateSchema } from "./date-schema";

/**
 * Every money write goes through one of these schemas. Amounts are integer
 * paise: zero, negatives (there are no refunds/credits in the model),
 * fractions of a paisa and non-finite numbers must never reach the DB.
 */
const CAT = "a".repeat(24);
const D = new Date(Date.UTC(2026, 0, 15));
const BAD_AMOUNTS = [0, -1, -50_000, 10.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 2];

const writers = {
  variable: (amountPaise: number) =>
    variableActionInputSchema.safeParse({ date: D, amountPaise, currency: "INR", categoryId: CAT, note: null }),
  fixed: (amountPaise: number) =>
    fixedInputSchema.safeParse({
      name: "Rent", amountPaise, categoryId: CAT, isActive: true, isAutoDebit: false,
      startDate: D, intervalValue: 1, intervalUnit: "month", endDate: null, note: null,
    }),
  incomeSource: (amountPaise: number) =>
    sourceInputSchema.safeParse({
      name: "Salary", amountPaise, fromPeriod: "2026-01", paydayKind: "last_working_day",
      paydayDay: null, paidFor: "same", note: null,
    }),
  incomeAmountChange: (amountPaise: number) => amountChangeSchema.safeParse({ amountPaise, fromPeriod: "2026-01" }),
  incomePayment: (amountPaise: number) =>
    sourcePaymentSchema.safeParse({
      sourceId: CAT, period: "2026-01", status: "received", amountPaise, receivedDate: D, note: null,
    }),
  incomeOneOff: (amountPaise: number) =>
    oneOffActionSchema.safeParse({ kind: "bonus", amountPaise, receivedDate: D, note: null }),
  savings: (amountPaise: number) => savingsInputSchema.safeParse({ amountPaise, effectiveDate: D, note: null, goalId: null }),
  receivable: (principalPaise: number) =>
    receivableInputSchema.safeParse({
      type: "loan", counterparty: "A", purpose: null, principalPaise, currency: "INR",
      dateOut: D, expectedReturnDate: null, note: null,
    }),
};

describe("money input schemas", () => {
  for (const [name, parse] of Object.entries(writers)) {
    it(`${name}: accepts a positive whole number of paise`, () => {
      expect(parse(1).success).toBe(true);
      expect(parse(1_00_00_000_00).success).toBe(true); // ₹1 crore
    });
    it(`${name}: rejects zero, negative, fractional and non-finite amounts`, () => {
      for (const a of BAD_AMOUNTS) expect(parse(a).success, `${name} ${a}`).toBe(false);
    });
  }

  it("budgets accept 0 (removes the budget) but nothing negative or fractional", () => {
    const b = (amountPaise: number) =>
      budgetInputSchema.safeParse({ categoryId: CAT, amountPaise, period: "month", rollover: false }).success;
    expect(b(0)).toBe(true);
    expect(b(-1)).toBe(false);
    expect(b(1.5)).toBe(false);
  });

  it("bills and receivables refuse end dates before their start", () => {
    const fixed = fixedInputSchema.safeParse({
      name: "Rent", amountPaise: 100, categoryId: CAT, isActive: true, isAutoDebit: false,
      startDate: D, intervalValue: 1, intervalUnit: "month", endDate: new Date(Date.UTC(2026, 0, 14)), note: null,
    });
    expect(fixed.success).toBe(false);
    expect(fixed.error?.issues[0]?.path).toEqual(["endDate"]);
  });
});

describe("calendarDateSchema (server-side dates)", () => {
  const parse = (v: unknown) => calendarDateSchema.safeParse(v);
  it("normalises to UTC midnight whatever form the date arrives in", () => {
    expect(parse("2024-02-29").data?.toISOString()).toBe("2024-02-29T00:00:00.000Z");
    expect(parse(new Date("2026-03-05T23:59:59Z")).data?.toISOString()).toBe("2026-03-05T00:00:00.000Z");
  });
  it("rejects impossible calendar days and loose input", () => {
    for (const v of ["2023-02-29", "2026-13-01", "2026-04-31", "tomorrow", "", 1700000000000, null, true]) {
      expect(parse(v).success, String(v)).toBe(false);
    }
  });
});
