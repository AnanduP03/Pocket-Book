import { describe, expect, it } from "vitest";
import { sweepErrorReaction } from "./sweep-errors";

describe("sweepErrorReaction", () => {
  it("refreshes on STALE without dismissing", () => {
    expect(sweepErrorReaction({ code: "STALE", message: "x" })).toMatchObject({
      refresh: true,
      dismiss: false,
      tone: "info",
    });
  });
  it.each(["ALREADY_SWEPT", "NOTHING_TO_SWEEP", "NO_SHORTFALL"])(
    "dismisses on %s",
    (code) => {
      expect(sweepErrorReaction({ code, message: "x" })).toMatchObject({
        refresh: true,
        dismiss: true,
      });
    },
  );
  it("passes other errors through", () => {
    expect(sweepErrorReaction({ code: "VALIDATION", message: "Bad" })).toEqual({
      message: "Bad",
      tone: "error",
      refresh: false,
      dismiss: false,
    });
  });
});
