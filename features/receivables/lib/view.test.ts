import { describe, expect, it } from "vitest";
import { dueLine, reminderText, toRows } from "./view";

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const item = (id: string, over: Partial<{ principalPaise: number; writtenOff: boolean; dateOut: Date; expectedReturnDate: Date | null }> = {}) => ({
  id,
  principalPaise: 1000,
  writtenOff: false,
  dateOut: utc(2026, 8, 1),
  expectedReturnDate: null,
  ...over,
});

describe("toRows", () => {
  const today = utc(2026, 12, 22);
  it("puts late and soon-due first, undated last, and splits closed", () => {
    const { open, closed } = toRows(
      [
        item("undated"),
        item("later", { expectedReturnDate: utc(2027, 1, 10) }),
        item("late", { expectedReturnDate: utc(2026, 12, 19) }),
        item("done"),
        item("gone", { writtenOff: true }),
      ],
      { done: 1000 },
      today,
    );
    expect(open.map((r) => r.item.id)).toEqual(["late", "later", "undated"]);
    expect(open[0]!.overdue).toBe(true);
    expect(open[0]!.daysToDue).toBe(-3);
    expect(closed.map((r) => r.item.id).sort()).toEqual(["done", "gone"]);
  });
  it("tracks partial repayment", () => {
    const { open } = toRows([item("a")], { a: 400 }, today);
    expect(open[0]).toMatchObject({ status: "partial", outstandingPaise: 600, recoveredPaise: 400 });
  });
});

describe("dueLine", () => {
  const d = utc(2027, 2, 14);
  it("words the due date", () => {
    expect(dueLine(null, null, "en-IN")).toBeNull();
    expect(dueLine(0, d, "en-IN")).toBe("Due today");
    expect(dueLine(1, d, "en-IN")).toBe("Due tomorrow");
    expect(dueLine(5, d, "en-IN")).toBe("Due in 5 days");
    expect(dueLine(-1, d, "en-IN")).toBe("1 day late");
    expect(dueLine(-3, d, "en-IN")).toBe("3 days late");
    expect(dueLine(54, d, "en-IN")).toBe("Due 14 Feb");
  });
});

describe("reminderText", () => {
  it("is short and polite", () => {
    expect(reminderText({ name: "Meera Iyer", outstanding: "₹26,250", purpose: null, type: "deposit" })).toBe(
      "Hi Meera, just a gentle reminder about the deposit. Whenever it suits you. Thanks!",
    );
    expect(reminderText({ name: "Arjun", outstanding: "₹2,000", purpose: "the trip", type: "loan" })).toContain(
      "the ₹2,000 for the trip",
    );
  });
});
