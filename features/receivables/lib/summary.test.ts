import { describe, it, expect } from "vitest";
import { receivablesSummary } from "./summary";
import type { PlainReceivable } from "@/db/repositories/receivables";

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));

function receivable(overrides: Partial<PlainReceivable> = {}): PlainReceivable {
  return {
    id: overrides.id ?? "r1",
    type: overrides.type ?? "loan",
    counterparty: "John",
    purpose: null,
    principalPaise: 20000,
    currency: "INR",
    dateOut: utc(2026, 6, 1),
    expectedReturnDate: null,
    writtenOff: false,
    countsInFreeCash: false,
    note: null,
    createdAt: utc(2026, 6, 1),
    updatedAt: utc(2026, 6, 1),
    ...overrides,
  };
}

describe("receivablesSummary", () => {
  const now = utc(2026, 7, 20);

  it("aggregates outstanding, recovered, and active counts", () => {
    const items = [
      receivable({ id: "r1", principalPaise: 20000 }), // recovered 8000 → partial
      receivable({ id: "r2", principalPaise: 5000 }), // recovered 5000 → settled
      receivable({ id: "r3", principalPaise: 3000 }), // recovered 0 → outstanding
    ];
    const recovered = new Map([
      ["r1", 8000],
      ["r2", 5000],
    ]);
    const s = receivablesSummary(items, recovered, now);
    expect(s.outstandingPaise).toBe(12000 + 3000);
    expect(s.recoveredPaise).toBe(13000);
    expect(s.activeCount).toBe(2); // r1 + r3 (r2 settled)
  });

  it("excludes written-off items from outstanding and active", () => {
    const items = [receivable({ id: "r1", writtenOff: true, principalPaise: 20000 })];
    const s = receivablesSummary(items, new Map(), now);
    expect(s.outstandingPaise).toBe(0);
    expect(s.activeCount).toBe(0);
  });

  it("counts overdue open items", () => {
    const items = [
      receivable({ id: "r1", expectedReturnDate: utc(2026, 7, 1) }), // overdue
      receivable({ id: "r2", expectedReturnDate: utc(2026, 8, 1) }), // future
    ];
    const s = receivablesSummary(items, new Map(), now);
    expect(s.overdueCount).toBe(1);
  });
});
