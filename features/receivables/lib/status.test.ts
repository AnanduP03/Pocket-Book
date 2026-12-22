import { describe, it, expect } from "vitest";
import { deriveStatus, isOverdue, outstandingPaise } from "./status";

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));

describe("outstandingPaise", () => {
  it("subtracts recovered from principal", () => {
    expect(outstandingPaise(20000, 8000)).toBe(12000);
  });
  it("never goes negative", () => {
    expect(outstandingPaise(20000, 25000)).toBe(0);
  });
});

describe("deriveStatus", () => {
  it("outstanding when nothing recovered", () => {
    expect(deriveStatus(20000, 0, false)).toBe("outstanding");
  });
  it("partial when some recovered", () => {
    expect(deriveStatus(20000, 8000, false)).toBe("partial");
  });
  it("settled when fully recovered", () => {
    expect(deriveStatus(20000, 20000, false)).toBe("settled");
  });
  it("settled when over-recovered", () => {
    expect(deriveStatus(20000, 21000, false)).toBe("settled");
  });
  it("written_off overrides everything", () => {
    expect(deriveStatus(20000, 8000, true)).toBe("written_off");
    expect(deriveStatus(20000, 0, true)).toBe("written_off");
  });
});

describe("isOverdue", () => {
  const now = utc(2026, 7, 20);
  it("false when no expected date", () => {
    expect(isOverdue(null, "outstanding", now)).toBe(false);
  });
  it("true when past date and still open", () => {
    expect(isOverdue(utc(2026, 7, 1), "outstanding", now)).toBe(true);
    expect(isOverdue(utc(2026, 7, 1), "partial", now)).toBe(true);
  });
  it("false when settled or written off even if past", () => {
    expect(isOverdue(utc(2026, 7, 1), "settled", now)).toBe(false);
    expect(isOverdue(utc(2026, 7, 1), "written_off", now)).toBe(false);
  });
  it("false when date is in the future", () => {
    expect(isOverdue(utc(2026, 8, 1), "outstanding", now)).toBe(false);
  });
  it("not overdue on the due day itself, whatever the clock time", () => {
    expect(isOverdue(utc(2026, 7, 20), "outstanding", now)).toBe(false);
    // A real instant later that day (what `new Date()` used to be).
    expect(isOverdue(utc(2026, 7, 20), "outstanding", new Date(Date.UTC(2026, 6, 20, 18)))).toBe(false);
    expect(isOverdue(utc(2026, 7, 19), "outstanding", now)).toBe(true);
  });
});
