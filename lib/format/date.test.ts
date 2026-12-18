import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  todayUtc,
  todayInTimeZone,
  DEFAULT_TIME_ZONE,
  startOfMonthUtc,
  endOfMonthUtc,
  isValidTimeZone,
  exclusiveEndOfDay,
  startOfNextMonthUtc,
  addUtcDays,
  normalizeDateInput,
} from "./date";

describe("todayUtc", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns UTC midnight of the calendar date in the default zone (IST)", () => {
    // 23:30 UTC on the 22nd is already 05:00 on the 23rd in India.
    vi.setSystemTime(new Date("2026-06-22T23:30:00.000Z"));
    expect(todayUtc().toISOString()).toBe("2026-06-23T00:00:00.000Z");
  });

  it("matches todayInTimeZone(DEFAULT_TIME_ZONE)", () => {
    vi.setSystemTime(new Date("2026-12-31T20:00:00.000Z"));
    expect(todayUtc().toISOString()).toBe(
      todayInTimeZone(DEFAULT_TIME_ZONE).toISOString(),
    );
  });
});

describe("todayInTimeZone", () => {
  it("IST 00:00–05:30 window resolves to the IST date, not the UTC date", () => {
    // 2026-03-04T19:00Z = 2026-03-05 00:30 IST
    const now = new Date("2026-03-04T19:00:00.000Z");
    expect(todayInTimeZone("Asia/Kolkata", now).toISOString()).toBe(
      "2026-03-05T00:00:00.000Z",
    );
    // 2026-03-04T23:59Z = 2026-03-05 05:29 IST
    expect(
      todayInTimeZone("Asia/Kolkata", new Date("2026-03-04T23:59:00.000Z"))
        .toISOString(),
    ).toBe("2026-03-05T00:00:00.000Z");
  });

  it("handles zones west of UTC", () => {
    const now = new Date("2026-03-05T03:00:00.000Z"); // 22:00 Mar 4 in New York
    expect(todayInTimeZone("America/New_York", now).toISOString()).toBe(
      "2026-03-04T00:00:00.000Z",
    );
    expect(todayInTimeZone("UTC", now).toISOString()).toBe(
      "2026-03-05T00:00:00.000Z",
    );
  });

  it("falls back to the default zone on an invalid zone", () => {
    const now = new Date("2026-03-04T19:00:00.000Z");
    expect(todayInTimeZone("Not/AZone", now).toISOString()).toBe(
      "2026-03-05T00:00:00.000Z",
    );
  });
});

describe("isValidTimeZone", () => {
  it("accepts IANA zones and rejects junk", () => {
    expect(isValidTimeZone("Asia/Kolkata")).toBe(true);
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("America/New_York")).toBe(true);
    expect(isValidTimeZone("Not/AZone")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
    expect(isValidTimeZone(5)).toBe(false);
    expect(isValidTimeZone(null)).toBe(false);
  });
});

describe("range helpers", () => {
  it("exclusiveEndOfDay is the next UTC midnight for midnight or end-of-day input", () => {
    expect(
      exclusiveEndOfDay(new Date("2026-02-28T00:00:00.000Z")).toISOString(),
    ).toBe("2026-03-01T00:00:00.000Z");
    expect(
      exclusiveEndOfDay(new Date("2026-02-28T23:59:59.999Z")).toISOString(),
    ).toBe("2026-03-01T00:00:00.000Z");
  });

  it("startOfNextMonthUtc rolls over the year", () => {
    expect(
      startOfNextMonthUtc(new Date("2026-12-18T10:00:00.000Z")).toISOString(),
    ).toBe("2027-01-01T00:00:00.000Z");
  });

  it("addUtcDays shifts by whole days", () => {
    expect(
      addUtcDays(new Date("2024-02-28T00:00:00.000Z"), 1).toISOString(),
    ).toBe("2024-02-29T00:00:00.000Z");
  });
});

describe("normalizeDateInput", () => {
  it("accepts strict YYYY-MM-DD", () => {
    expect(normalizeDateInput("2026-03-05")?.toISOString()).toBe(
      "2026-03-05T00:00:00.000Z",
    );
  });

  it("rejects impossible calendar dates", () => {
    expect(normalizeDateInput("2026-02-30")).toBeNull();
    expect(normalizeDateInput("2026-13-01")).toBeNull();
  });

  it("takes the calendar date as written from ISO date-times", () => {
    expect(
      normalizeDateInput("2026-03-05T00:00:00+05:30")?.toISOString(),
    ).toBe("2026-03-05T00:00:00.000Z");
    expect(
      normalizeDateInput("2026-03-05T18:45:12.345Z")?.toISOString(),
    ).toBe("2026-03-05T00:00:00.000Z");
  });

  it("normalises Date instances to UTC midnight", () => {
    expect(
      normalizeDateInput(new Date("2026-03-05T13:00:00.000Z"))?.toISOString(),
    ).toBe("2026-03-05T00:00:00.000Z");
    expect(normalizeDateInput(new Date("nope"))).toBeNull();
  });

  it("rejects null, numbers, booleans and loose strings", () => {
    expect(normalizeDateInput(null)).toBeNull();
    expect(normalizeDateInput(undefined)).toBeNull();
    expect(normalizeDateInput(1_700_000_000_000)).toBeNull();
    expect(normalizeDateInput(true)).toBeNull();
    expect(normalizeDateInput("March 5 2026")).toBeNull();
    expect(normalizeDateInput("2026-3-5")).toBeNull();
    expect(normalizeDateInput("")).toBeNull();
  });
});

describe("startOfMonthUtc / endOfMonthUtc", () => {
  it("startOfMonthUtc returns 1st of the month at UTC midnight", () => {
    const ref = new Date("2026-06-15T18:30:00.000Z");
    expect(startOfMonthUtc(ref).toISOString()).toBe("2026-06-01T00:00:00.000Z");
  });

  it("endOfMonthUtc returns the last day of the month at UTC midnight", () => {
    const ref = new Date("2026-06-15T18:30:00.000Z");
    expect(endOfMonthUtc(ref).toISOString()).toBe("2026-06-30T00:00:00.000Z");
  });

  it("endOfMonthUtc handles February in a leap year", () => {
    expect(
      endOfMonthUtc(new Date("2024-02-10T00:00:00.000Z")).toISOString(),
    ).toBe("2024-02-29T00:00:00.000Z");
  });

  it("endOfMonthUtc handles February in a non-leap year", () => {
    expect(
      endOfMonthUtc(new Date("2026-02-10T00:00:00.000Z")).toISOString(),
    ).toBe("2026-02-28T00:00:00.000Z");
  });
});
