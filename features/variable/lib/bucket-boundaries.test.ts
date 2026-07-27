import { describe, it, expect } from "vitest";
import { bucketBoundaries } from "./bucket-boundaries";

const utc = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m - 1, d));

describe("bucketBoundaries", () => {
  it("uses day unit for spans <= 14 days", () => {
    const result = bucketBoundaries(utc(2026, 5, 1), utc(2026, 5, 10));
    expect(result.unit).toBe("day");
    expect(result.buckets).toHaveLength(10);
    expect(result.buckets[0]).toEqual(utc(2026, 5, 1));
    expect(result.buckets[9]).toEqual(utc(2026, 5, 10));
  });

  it("uses day unit at exactly 14-day boundary", () => {
    const result = bucketBoundaries(utc(2026, 5, 1), utc(2026, 5, 14));
    expect(result.unit).toBe("day");
    expect(result.buckets).toHaveLength(14);
  });

  it("uses week unit for spans 15-365 days", () => {
    const result = bucketBoundaries(utc(2026, 5, 1), utc(2026, 5, 30));
    expect(result.unit).toBe("week");
    // May 1 2026 is a Friday. ISO Monday on-or-before is Apr 27 2026.
    expect(result.buckets[0]).toEqual(utc(2026, 4, 27));
    // Each subsequent bucket is +7 days.
    expect(result.buckets[1]).toEqual(utc(2026, 5, 4));
  });

  it("uses week unit at 91-day boundary", () => {
    const result = bucketBoundaries(utc(2026, 1, 1), utc(2026, 4, 1));
    expect(result.unit).toBe("week");
  });

  it("uses month unit for spans > 365 days", () => {
    const result = bucketBoundaries(utc(2025, 1, 1), utc(2026, 6, 1));
    expect(result.unit).toBe("month");
    expect(result.buckets[0]).toEqual(utc(2025, 1, 1));
    // Subsequent bucket is first of next month.
    expect(result.buckets[1]).toEqual(utc(2025, 2, 1));
  });

  it("aligns week buckets to ISO Monday when start is already a Monday", () => {
    // May 4 2026 is a Monday.
    const result = bucketBoundaries(utc(2026, 5, 4), utc(2026, 5, 31));
    expect(result.unit).toBe("week");
    expect(result.buckets[0]).toEqual(utc(2026, 5, 4));
  });

  it("returns an empty bucket list when end is before start", () => {
    const result = bucketBoundaries(utc(2026, 5, 10), utc(2026, 5, 1));
    expect(result.buckets).toEqual([]);
  });

  it("returns one bucket when start equals end", () => {
    const result = bucketBoundaries(utc(2026, 5, 1), utc(2026, 5, 1));
    expect(result.unit).toBe("day");
    expect(result.buckets).toHaveLength(1);
    expect(result.buckets[0]).toEqual(utc(2026, 5, 1));
  });

  it("truncates day-of-month for month bucketing when start is mid-month", () => {
    const result = bucketBoundaries(utc(2024, 1, 15), utc(2026, 6, 15));
    expect(result.unit).toBe("month");
    // First bucket is start-of-month for the month containing `start`.
    expect(result.buckets[0]).toEqual(utc(2024, 1, 1));
  });
});
