import { describe, it, expect } from "vitest";
import { formatBucketLabel } from "./format-bucket-label";

const utc = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m - 1, d));

describe("formatBucketLabel", () => {
  it("formats day buckets as 'MMM d'", () => {
    expect(formatBucketLabel(utc(2026, 5, 3), "day", "en-US")).toBe("May 3");
  });

  it("formats week buckets as 'MMM d' of the ISO Monday", () => {
    // Caller passes the Monday date directly.
    expect(formatBucketLabel(utc(2026, 5, 4), "week", "en-US")).toBe("May 4");
  });

  it("formats month buckets as 'MMM yyyy'", () => {
    expect(formatBucketLabel(utc(2026, 5, 1), "month", "en-US")).toBe(
      "May 2026",
    );
  });

  it("handles December → January year rollover for month unit", () => {
    expect(formatBucketLabel(utc(2025, 12, 1), "month", "en-US")).toBe(
      "Dec 2025",
    );
    expect(formatBucketLabel(utc(2026, 1, 1), "month", "en-US")).toBe(
      "Jan 2026",
    );
  });

  it("respects the caller's locale for day formatting", () => {
    // en-GB uses "3 May" ordering.
    const label = formatBucketLabel(utc(2026, 5, 3), "day", "en-GB");
    expect(label).toMatch(/3.*May|May.*3/);
    expect(label).not.toBe("");
  });
});
