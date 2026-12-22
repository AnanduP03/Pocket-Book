import { describe, expect, it } from "vitest";
import { safeReturnTo } from "./return-to";

describe("safeReturnTo", () => {
  it("defaults to Home", () => {
    expect(safeReturnTo(undefined)).toBe("/dashboard");
    expect(safeReturnTo("")).toBe("/dashboard");
  });

  it("keeps same-site paths", () => {
    expect(safeReturnTo("/fixed?status=unpaid")).toBe("/fixed?status=unpaid");
  });

  it("rejects anything that could leave the site", () => {
    for (const bad of ["https://evil.test", "//evil.test", "/\\evil.test", "evil", "/a\nb"]) {
      expect(safeReturnTo(bad)).toBe("/dashboard");
    }
  });
});
