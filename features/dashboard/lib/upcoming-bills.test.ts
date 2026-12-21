import { describe, expect, it } from "vitest";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import { upcomingBills } from "./upcoming-bills";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);

function bill(over: Partial<PlainFixedExpense>): PlainFixedExpense {
  return {
    id: "1",
    name: "Rent",
    amountPaise: 1_200_000,
    categoryId: "c",
    isActive: true,
    isAutoDebit: false,
    startDate: d("2026-01-23"),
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

describe("upcomingBills", () => {
  const today = d("2026-12-21");

  it("lists the next renewals soonest first with day counts", () => {
    const out = upcomingBills(
      [
        bill({ id: "a", name: "Insurance", startDate: d("2026-01-30") }),
        bill({ id: "b", name: "Rent" }),
      ],
      today,
    );
    expect(out.map((b) => [b.name, b.daysAway])).toEqual([
      ["Rent", 2],
      ["Insurance", 9],
    ]);
  });

  it("skips inactive bills, today's cycle and anything past the horizon", () => {
    const out = upcomingBills(
      [
        bill({ id: "a", isActive: false }),
        bill({ id: "b", name: "Today", startDate: d("2026-01-21") }),
        bill({ id: "c", name: "Yearly", startDate: d("2025-05-02"), intervalUnit: "year" }),
      ],
      today,
    );
    expect(out).toEqual([]);
  });

  it("respects the limit", () => {
    const many = ["22", "23", "24", "25"].map((day, i) =>
      bill({ id: String(i), name: `B${i}`, startDate: d(`2026-01-${day}`) }),
    );
    expect(upcomingBills(many, today, { limit: 2 })).toHaveLength(2);
  });
});
