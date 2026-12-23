import { describe, expect, it } from "vitest";
import { layoutMoney, MAX_ROWS, PREVIEW_ROWS, type SectionSize } from "./layout";

const s = (items: number, hasBars = false, hasTotal = items > 0): SectionSize => ({ items, hasBars, hasTotal });

describe("layoutMoney", () => {
  it("balances a mix of long, short and empty sections", () => {
    // Income 2, Budgets 10, Cards 3, Savings 1 goal, nobody owes anything.
    const out = layoutMoney([s(2), s(10, true), s(3), s(1, true), s(0)]);
    expect(out.splitAt).toBe(2);
    expect(out.rows).toEqual([2, 3, 3, 1, 0]);
  });

  it("gives a short column's spare room to a section that's hiding rows", () => {
    // After the third: 646px left, 517px right, so two more goals fit (605px).
    // After the second it would be 411 to 752, too far to fill.
    const out = layoutMoney([s(1), s(10, true), s(3), s(5, true), s(3)]);
    expect(out).toEqual({ splitAt: 3, rows: [1, 3, 3, 5, 3] });
  });

  it("splits a brand-new account near the middle", () => {
    const out = layoutMoney([s(0), s(0), s(0), s(0), s(0)]);
    expect([2, 3]).toContain(out.splitAt);
  });

  it("never shows more rows than exist or than the cap, and never fewer than the preview", () => {
    const counts = [0, 1, 2, 3, 4, 7, 20];
    for (const a of counts)
      for (const b of counts)
        for (const c of counts)
          for (const d of counts) {
            const sizes = [s(a), s(b, true), s(c), s(d, true), s(2)];
            const { rows, splitAt } = layoutMoney(sizes);
            expect(splitAt).toBeGreaterThan(0);
            expect(splitAt).toBeLessThan(5);
            rows.forEach((r, i) => {
              expect(r).toBeLessThanOrEqual(Math.min(sizes[i]!.items, MAX_ROWS));
              expect(r).toBeGreaterThanOrEqual(Math.min(sizes[i]!.items, PREVIEW_ROWS));
            });
          }
  });
});
