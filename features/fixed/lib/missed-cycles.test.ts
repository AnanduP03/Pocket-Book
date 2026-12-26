import { describe, expect, it } from "vitest";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import { MISSED_PER_BILL, missedCycles } from "./missed-cycles";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);

function bill(over: Partial<PlainFixedExpense> = {}): PlainFixedExpense {
  return {
    id: "1",
    name: "Broadband",
    amountPaise: 90_000,
    categoryId: "c",
    isActive: true,
    isAutoDebit: false,
    startDate: d("2026-01-05"),
    intervalValue: 1,
    intervalUnit: "month",
    endDate: null,
    lastPaidDate: null,
    skippedCycles: [],
    note: null,
    createdAt: d("2026-01-01"),
    updatedAt: d("2026-01-01"),
    ...over,
  };
}
const pay = (cycle: string | null, paid = cycle!) => ({
  fixedExpenseId: "1",
  amountPaise: 90_000,
  paidDate: d(paid),
  cycleStart: cycle ? d(cycle) : null,
});
const missed = (
  f: PlainFixedExpense,
  payments: ReturnType<typeof pay>[] = [],
  today = "2026-12-26",
) =>
  missedCycles(f, payments, d(today), f.createdAt).map((c) =>
    c.start.toISOString().slice(0, 10),
  );

describe("missedCycles", () => {
  it("finds a gap between paid cycles, never the current one", () => {
    expect(missed(bill(), [pay("2026-09-05"), pay("2026-10-05")])).toEqual(["2026-11-05"]);
  });

  it("only looks back 90 days, by when the cycle ended", () => {
    // 90 days before 26 Dec is 27 Sep: the 5 Sep cycle ended after that.
    expect(missed(bill())).toEqual(["2026-11-05", "2026-10-05", "2026-09-05"]);
  });

  it("offers the last cycle once the bill has ended", () => {
    const f = bill({ startDate: d("2027-01-02"), endDate: d("2027-03-02"), createdAt: d("2026-12-20") });
    const paid = [pay("2027-01-02"), pay("2027-02-02")];
    expect(missed(f, paid, "2027-03-02")).toEqual([]);
    expect(missed(f, paid, "2027-03-03")).toEqual(["2027-03-02"]);
    expect(missed(f, paid, "2027-04-20")).toEqual(["2027-03-02"]);
    expect(missed({ ...f, createdAt: d("2027-03-10") }, [], "2027-03-10")).toEqual([]);
  });

  it("finds a missed yearly payment after the next one falls due", () => {
    const f = bill({ intervalUnit: "year", startDate: d("2025-12-10"), createdAt: d("2025-12-01") });
    expect(missed(f)).toEqual(["2025-12-10"]);
  });

  it("finds weekly cycles missed this month", () => {
    const f = bill({ intervalUnit: "week", startDate: d("2026-12-01"), createdAt: d("2026-12-01") });
    expect(missed(f, [pay("2026-12-08")])).toEqual(["2026-12-15", "2026-12-01"]);
  });

  it("leaves out skipped cycles and paused bills, keeps held ones", () => {
    const paid = [pay("2026-09-05"), pay("2026-10-05")];
    expect(missed(bill({ skippedCycles: [d("2026-11-05")] }), paid)).toEqual([]);
    expect(missed(bill({ isActive: false }), paid)).toEqual([]);
    expect(missed(bill({ heldCycles: [d("2026-11-05")] }), paid)).toEqual(["2026-11-05"]);
  });

  it("starts at the cycle running when the bill was added", () => {
    expect(missed(bill({ createdAt: d("2026-11-20") }))).toEqual(["2026-11-05"]);
    expect(missed(bill({ createdAt: d("2026-12-20") }))).toEqual([]);
  });

  it("counts payments recorded before the due date moved", () => {
    // Paid on the 5th, now due on the 10th.
    const paid = [pay("2026-09-05"), pay("2026-10-05"), pay("2026-11-05"), pay("2026-12-05")];
    expect(missed(bill({ startDate: d("2026-01-10") }), paid)).toEqual([]);
  });

  it("doesn't flag cycles from before a reschedule or a resume", () => {
    const f = bill({ intervalUnit: "week", missedFrom: d("2026-12-26") });
    expect(missed(f, [pay("2026-12-05")])).toEqual([]);
    expect(missed(bill({ missedFrom: d("2026-12-01") }))).toEqual(["2026-11-05"]);
  });

  it("places old payments that have no cycle by their paid date", () => {
    expect(missed(bill(), [pay("2026-09-05"), pay("2026-10-05"), pay(null, "2026-11-20")])).toEqual([]);
  });

  it("handles month-end due dates", () => {
    const f = bill({ startDate: d("2027-01-31"), createdAt: d("2027-01-01") });
    expect(missed(f, [pay("2027-01-31")], "2027-03-31")).toEqual(["2027-02-28"]);
  });

  it("caps a daily bill, newest first", () => {
    const out = missed(bill({ intervalUnit: "day" }));
    expect(out).toHaveLength(MISSED_PER_BILL);
    expect(out[0]).toBe("2026-12-25");
  });
});
