import { describe, expect, it } from "vitest";
import { reviveDates, toQuery } from "./internal-api";

describe("reviveDates", () => {
  it("revives only the listed keys, at any depth", () => {
    const out = reviveDates(
      { items: [{ date: "2026-12-01T00:00:00.000Z", note: "2026-12-01T00:00:00.000Z" }] },
      new Set(["date"]),
    );
    expect(out.items[0]!.date).toBeInstanceOf(Date);
    expect(typeof out.items[0]!.note).toBe("string");
  });
  it("leaves nulls and non-ISO strings alone", () => {
    expect(reviveDates({ date: null, d2: "x" }, new Set(["date", "d2"]))).toEqual({
      date: null,
      d2: "x",
    });
  });
});

describe("toQuery", () => {
  it("skips empty values and joins arrays", () => {
    expect(toQuery({ a: 1, b: "", c: null, d: ["x", "y"], e: [] })).toBe("?a=1&d=x%2Cy");
  });
});
