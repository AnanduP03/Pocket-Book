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
