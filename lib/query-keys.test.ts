import { describe, expect, it, vi } from "vitest";
import type { QueryClient } from "@tanstack/react-query";
import { invalidateFor, qk } from "./query-keys";

describe("qk", () => {
  it("nests related keys under one root", () => {
    expect(qk.fixed.autoDebit[0]).toBe("fixed");
    expect(qk.fixed.payments("2026-12", ["b", "a"])).toEqual([
      "fixed",
      "payments",
      "2026-12",
      "a,b",
    ]);
    expect(qk.variable.summary({ a: 1 }).slice(0, 2)).toEqual(["variable", "summary"]);
    expect(qk.receivables.recoveries("x")[0]).toBe("receivables");
  });
});

describe("invalidateFor", () => {
  it("invalidates each affected root once", async () => {
    const invalidateQueries = vi.fn(async () => {});
    const qc = { invalidateQueries } as unknown as QueryClient;
    await invalidateFor(qc, "receivables", "savings");
    const keys = invalidateQueries.mock.calls.map(
      (c) => (c as unknown as [{ queryKey: string[] }])[0].queryKey.join("/"),
    );
    // Receivables also write "Lent" spending, "Money back" income and may
    // create the Lent category; savings overlaps and is still invalidated once.
    expect(keys.sort()).toEqual([
      "categories",
      "dashboard",
      "income",
      "receivables",
      "savings",
      "variable",
    ]);
  });
});
