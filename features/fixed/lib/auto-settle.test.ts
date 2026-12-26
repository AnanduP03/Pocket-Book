import { describe, expect, it } from "vitest";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import { autoDebitsToSettle } from "./auto-settle";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);

function bill(over: Partial<PlainFixedExpense>): PlainFixedExpense {
  return {
    id: "1",
    name: "Netflix",
    amountPaise: 64_900,
    categoryId: "c",
    isActive: true,
    isAutoDebit: true,
    startDate: d("2026-01-10"),
    intervalValue: 1,
    intervalUnit: "month",
    endDate: null,
    lastPaidDate: null,
    skippedCycles: [],
    note: null,
    createdAt: d("2026-01-01"),
    updatedAt: d("2026-01-01"),
    ...over,
  } as PlainFixedExpense;
}

describe("autoDebitsToSettle", () => {
  const today = d("2026-12-21");

  it("settles an unpaid auto-debit at its cycle's due date", () => {
    expect(autoDebitsToSettle([bill({})], today)).toEqual([
      { fixedExpenseId: "1", cycleStart: d("2026-12-10"), amountPaise: 64_900 },
    ]);
  });

  it("settles a bill due today", () => {
    const out = autoDebitsToSettle([bill({ startDate: d("2026-01-21") })], today);
    expect(out[0]?.cycleStart).toEqual(today);
  });

  it("leaves manual, paid, skipped, paused and not-yet-started bills alone", () => {
    const out = autoDebitsToSettle(
      [
        bill({ id: "manual", isAutoDebit: false }),
        bill({ id: "paid", lastPaidDate: d("2026-12-10") }),
        bill({ id: "skipped", skippedCycles: [d("2026-12-10")] }),
        bill({ id: "paused", isActive: false }),
        bill({ id: "future", startDate: d("2027-01-05") }),
      ],
      today,
    );
    expect(out).toEqual([]);
  });

  it("skips a cycle the user un-paid", () => {
    const out = autoDebitsToSettle(
      [bill({ heldCycles: [d("2026-12-10")] })],
      today,
    );
    expect(out).toEqual([]);
  });

  it("only settles the current cycle, even when earlier ones were missed", () => {
    const out = autoDebitsToSettle(
      [bill({ lastPaidDate: d("2026-09-10") })],
      today,
    );
    expect(out.map((i) => i.cycleStart)).toEqual([d("2026-12-10")]);
  });
});

describe("autoDebitsToSettle: the last cycle of a bill that ended", () => {
  // Due on the 2nd, January to March, ending on the last due date.
  const emi = (over: Partial<PlainFixedExpense> = {}) =>
    bill({
      amountPaise: 200_200,
      startDate: d("2027-01-02"),
      endDate: d("2027-03-02"),
      lastPaidDate: d("2027-02-02"),
      createdAt: d("2026-12-20"),
      ...over,
    });
  const starts = (f: PlainFixedExpense, day: string) =>
    autoDebitsToSettle([f], d(day)).map((i) => i.cycleStart);

  it("still settles it for as long as the cycle would normally run", () => {
    for (const day of ["2027-03-02", "2027-03-03", "2027-04-01"]) {
      expect(starts(emi(), day)).toEqual([d("2027-03-02")]);
    }
    expect(starts(emi(), "2027-04-02")).toEqual([]);
  });

  it("uses the due date when the bill ends mid-cycle", () => {
    expect(starts(emi({ endDate: d("2027-03-20") }), "2027-03-25")).toEqual([d("2027-03-02")]);
  });

  it("works for a yearly bill", () => {
    const yearly = emi({ intervalUnit: "year", endDate: d("2027-06-30"), lastPaidDate: null });
    expect(starts(yearly, "2027-07-01")).toEqual([d("2027-01-02")]);
  });

  it("leaves it alone when paid, skipped, held, paused or manual", () => {
    const day = "2027-03-03";
    expect(starts(emi({ lastPaidDate: d("2027-03-02") }), day)).toEqual([]);
    expect(starts(emi({ skippedCycles: [d("2027-03-02")] }), day)).toEqual([]);
    expect(starts(emi({ heldCycles: [d("2027-03-02")] }), day)).toEqual([]);
    expect(starts(emi({ isActive: false }), day)).toEqual([]);
    expect(starts(emi({ isAutoDebit: false }), day)).toEqual([]);
  });

  it("records nothing for a bill added after it had ended", () => {
    expect(starts(emi({ createdAt: d("2027-03-10") }), "2027-03-10")).toEqual([]);
  });
});
