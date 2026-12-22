import { describe, expect, it } from "vitest";
import { currencyMismatch } from "./currency";

describe("currencyMismatch", () => {
  it("accepts the user's currency, case-insensitively, and absent values", () => {
    expect(currencyMismatch("INR", "INR")).toBeNull();
    expect(currencyMismatch("inr", "INR")).toBeNull();
    expect(currencyMismatch(undefined, "USD")).toBeNull();
  });
  it("rejects anything else with a reason", () => {
    expect(currencyMismatch("USD", "INR")).toMatch(/Only INR is supported/);
    // The old API default ("INR") must not slip into a USD user's totals.
    expect(currencyMismatch("INR", "USD")).toMatch(/Only USD/);
  });
});
