import { describe, it, expect } from "vitest";
import { heroViewModel } from "./hero-view-model";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import type { PlainPayment } from "@/db/repositories/payments";

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));

function fixed(overrides: Partial<PlainFixedExpense> = {}): PlainFixedExpense {
  return {
    id: "f1",
    name: "Bill",
    amountPaise: 100_000,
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
    id: "p1",
    fixedExpenseId: "f1",
    paidDate: utc(2026, 7, 5),
    amountPaise: 100_000,
    note: null,
    usedThisCycle: null,
    createdAt: utc(2026, 7, 5),
    updatedAt: utc(2026, 7, 5),
    ...overrides,
  };
}

describe("heroViewModel", () => {
  const now = utc(2026, 7, 15);

  it("computes this-month numbers from items and payments", () => {
    const items = [fixed({ id: "a", amountPaise: 100_000 }), fixed({ id: "b", amountPaise: 50_000 })];
    const payments = [payment({ id: "p1", fixedExpenseId: "a", amountPaise: 100_000 })];
    const vm = heroViewModel(items, payments, now);
    expect(vm.thisMonth.duePaise).toBe(150_000);
    expect(vm.thisMonth.paidPaise).toBe(100_000);
    expect(vm.thisMonth.remainingPaise).toBe(50_000);
    expect(vm.thisMonth.allPaid).toBe(false);
    expect(vm.thisMonth.nothingDue).toBe(false);
  });

  it("flags allPaid when remaining hits zero with due > 0", () => {
    const items = [fixed({ amountPaise: 100_000 })];
    const payments = [payment({ amountPaise: 100_000 })];
    const vm = heroViewModel(items, payments, now);
    expect(vm.thisMonth.allPaid).toBe(true);
    expect(vm.thisMonth.nothingDue).toBe(false);
  });

  it("flags nothingDue when due is zero", () => {
    const items = [
      fixed({ isActive: false, amountPaise: 100_000 }),
    ];
    const vm = heroViewModel(items, [], now);
    expect(vm.thisMonth.duePaise).toBe(0);
    expect(vm.thisMonth.nothingDue).toBe(true);
    expect(vm.thisMonth.allPaid).toBe(false);
  });

  it("computes annual outlay + composition for active items only", () => {
    const items = [
      fixed({ id: "a", intervalUnit: "month", intervalValue: 1, amountPaise: 100_000 }),
      fixed({ id: "b", intervalUnit: "year", intervalValue: 1, amountPaise: 600_000 }),
      fixed({ id: "c", isActive: false, amountPaise: 999_999 }),
    ];
    const vm = heroViewModel(items, [], now);
    // 12 × 100_000 + 1 × 600_000 = 1_800_000
    expect(vm.annual.totalPaise).toBe(1_800_000);
    expect(vm.annual.monthlyEquivPaise).toBe(150_000);
    expect(vm.annual.monthlyBills).toBe(1);
    expect(vm.annual.subscriptions).toBe(1);
  });

  it("returns zero annual state when no active items exist", () => {
    const vm = heroViewModel([], [], now);
    expect(vm.annual.totalPaise).toBe(0);
    expect(vm.annual.monthlyEquivPaise).toBe(0);
    expect(vm.annual.monthlyBills).toBe(0);
    expect(vm.annual.subscriptions).toBe(0);
    expect(vm.annual.byCategory).toEqual([]);
  });

  it("splits annual spend by category, largest first, active items only", () => {
    const items = [
      fixed({ id: "a", categoryId: "rent", intervalUnit: "month", intervalValue: 1, amountPaise: 100_000 }),
      fixed({ id: "b", categoryId: "media", intervalUnit: "year", intervalValue: 1, amountPaise: 600_000 }),
      fixed({ id: "c", categoryId: "media", intervalUnit: "month", intervalValue: 1, amountPaise: 10_000 }),
      fixed({ id: "d", categoryId: "gone", isActive: false, amountPaise: 999_999 }),
    ];
    const vm = heroViewModel(items, [], now);
    expect(vm.annual.byCategory).toEqual([
      { categoryId: "rent", paise: 1_200_000 }, // 12 × 100_000
      { categoryId: "media", paise: 720_000 }, // 600_000 + 12 × 10_000
    ]);
  });

  it("counts upcoming bills (future start dates) for active items", () => {
    const items = [
      fixed({ id: "a", startDate: utc(2026, 9, 1) }), // starts later → upcoming
      fixed({ id: "b", startDate: utc(2026, 1, 1) }), // overdue this cycle
      fixed({ id: "c", isActive: false, startDate: utc(2026, 9, 1) }), // inactive, not counted
    ];
    const vm = heroViewModel(items, [], now);
    expect(vm.thisMonth.upcomingCount).toBe(1);
  });
});
