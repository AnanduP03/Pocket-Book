import { describe, expect, it } from "vitest";
import { foldDeletedGoals } from "./goal-balances";

const fold = (rows: [string | null, number][], live: string[]) =>
  Object.fromEntries([...foldDeletedGoals(rows, live)].map(([k, v]) => [k ?? "none", v]));

describe("foldDeletedGoals", () => {
  it("moves deleted goals' money to no goal", () => {
    expect(fold([["trip", 500], ["gone", 300], ["old", 50], [null, 100]], ["trip"])).toEqual({
      trip: 500,
      none: 450,
    });
  });
  it("puts everything in no goal when none are left", () => {
    expect(fold([["gone", 300]], [])).toEqual({ none: 300 });
  });
  it("nets a withdrawal recorded against no goal", () => {
    expect(fold([["gone", 300], [null, -120]], [])).toEqual({ none: 180 });
  });
  it("keeps the goal carried over from the old single-goal setting", () => {
    expect(fold([["legacy-general", 700]], ["legacy-general"])).toEqual({ "legacy-general": 700 });
  });
});
