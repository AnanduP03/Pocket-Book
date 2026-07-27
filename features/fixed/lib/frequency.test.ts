import { describe, it, expect } from "vitest";
import { frequencyLabel, frequencyBucket } from "./frequency";

describe("frequencyLabel", () => {
  it("names common cadences", () => {
    expect(frequencyLabel("day", 1)).toBe("Daily");
    expect(frequencyLabel("week", 1)).toBe("Weekly");
    expect(frequencyLabel("month", 1)).toBe("Monthly");
    expect(frequencyLabel("month", 3)).toBe("Quarterly");
    expect(frequencyLabel("month", 6)).toBe("Every 6 months");
    expect(frequencyLabel("year", 1)).toBe("Yearly");
  });

  it("falls back to 'Every N units' for custom intervals", () => {
    expect(frequencyLabel("day", 10)).toBe("Every 10 days");
    expect(frequencyLabel("week", 2)).toBe("Every 2 weeks");
    expect(frequencyLabel("month", 4)).toBe("Every 4 months");
    expect(frequencyLabel("year", 2)).toBe("Every 2 years");
  });
});

describe("frequencyBucket", () => {
  it("buckets the filterable cadences", () => {
    expect(frequencyBucket("month", 1)).toBe("monthly");
    expect(frequencyBucket("month", 3)).toBe("quarterly");
    expect(frequencyBucket("year", 1)).toBe("yearly");
  });

  it("collapses everything else into 'other'", () => {
    expect(frequencyBucket("day", 1)).toBe("other");
    expect(frequencyBucket("week", 1)).toBe("other");
    expect(frequencyBucket("month", 6)).toBe("other");
    expect(frequencyBucket("year", 2)).toBe("other");
  });
});
