import { describe, it, expect } from "vitest";
import { rangeLabel, priorWindowLabel } from "./range-label";

const utc = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m - 1, d));

const now = utc(2026, 6, 15); // Monday Jun 15 2026

describe("rangeLabel", () => {
  it("returns 'All time' when both bounds are null", () => {
    expect(rangeLabel(null, null, now, "en-US")).toBe("All time");
  });

  it("returns 'This month' when range spans the current calendar month", () => {
    const start = utc(2026, 6, 1);
    const end = utc(2026, 6, 30);
    expect(rangeLabel(start, end, now, "en-US")).toBe("This month");
  });

  it("returns 'Last 30 days' for a 30-day window ending today", () => {
    const start = utc(2026, 5, 16); // 30 days before Jun 15
    const end = utc(2026, 6, 15);
    expect(rangeLabel(start, end, now, "en-US")).toBe("Last 30 days");
  });

  it("returns 'Last 90 days' for a 90-day window ending today", () => {
    const start = utc(2026, 3, 17); // 90 days before Jun 15
    const end = utc(2026, 6, 15);
    expect(rangeLabel(start, end, now, "en-US")).toBe("Last 90 days");
  });

  it("returns a formatted date span for a custom range", () => {
    const label = rangeLabel(utc(2026, 5, 1), utc(2026, 5, 15), now, "en-US");
    expect(label).toContain("May");
    expect(label).toContain("–"); // en-dash between dates
  });

  it("returns a single date when start equals end", () => {
    const label = rangeLabel(utc(2026, 5, 1), utc(2026, 5, 1), now, "en-US");
    expect(label).toContain("May 1");
    expect(label).not.toContain("–");
  });

  it("falls back to a span label when only one bound is set", () => {
    const label = rangeLabel(utc(2026, 5, 1), null, now, "en-US");
    expect(label.length).toBeGreaterThan(0);
  });
});

describe("priorWindowLabel", () => {
  it("returns null when start is null (unbounded — no prior)", () => {
    expect(priorWindowLabel(null, utc(2026, 6, 15), "en-US")).toBeNull();
  });

  it("returns null when end is null (unbounded — no prior)", () => {
    expect(priorWindowLabel(utc(2026, 6, 1), null, "en-US")).toBeNull();
  });

  it("describes the same-length window immediately before the range", () => {
    // Range: May 1 – May 15 (15 days). Prior: Apr 16 – Apr 30.
    const label = priorWindowLabel(utc(2026, 5, 1), utc(2026, 5, 15), "en-US");
    expect(label).toContain("Apr 16");
    expect(label).toContain("Apr 30");
  });
});
