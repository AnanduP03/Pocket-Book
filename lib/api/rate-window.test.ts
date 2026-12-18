import { describe, expect, it } from "vitest";
import {
  evaluateWindow,
  nextWindow,
  rateLimitHeaders,
  storageFailureResult,
  windowUpdatePipeline,
} from "./rate-window";

const t0 = new Date("2026-01-01T00:00:00.000Z");
const at = (sec: number) => new Date(t0.getTime() + sec * 1000);

describe("nextWindow", () => {
  it("starts a window on first hit", () => {
    expect(nextWindow(null, t0, 60)).toEqual({ count: 1, resetAt: at(60) });
  });

  it("increments inside a live window without moving resetAt", () => {
    const w = nextWindow({ count: 3, resetAt: at(60) }, at(10), 60);
    expect(w).toEqual({ count: 4, resetAt: at(60) });
  });

  it("restarts once the window has expired (boundary is exclusive)", () => {
    expect(nextWindow({ count: 99, resetAt: at(60) }, at(60), 60)).toEqual({
      count: 1,
      resetAt: at(120),
    });
  });
});

describe("evaluateWindow", () => {
  it("allows up to and including the limit", () => {
    const r = evaluateWindow({ count: 5, resetAt: at(30) }, 5, t0);
    expect(r).toMatchObject({ ok: true, remaining: 0, retryAfterSec: 30 });
  });

  it("blocks past the limit with a positive retry-after", () => {
    const r = evaluateWindow({ count: 6, resetAt: at(0.2) }, 5, t0);
    expect(r).toMatchObject({ ok: false, remaining: 0, retryAfterSec: 1 });
  });
});

describe("storageFailureResult", () => {
  it("fails open by default and closed when asked", () => {
    expect(storageFailureResult(10, t0, false).ok).toBe(true);
    const closed = storageFailureResult(10, t0, true);
    expect(closed.ok).toBe(false);
    expect(closed.retryAfterSec).toBeGreaterThan(0);
  });
});

describe("windowUpdatePipeline", () => {
  it("is a single $set stage whose conditions read the stored resetAt", () => {
    const [stage, ...rest] = windowUpdatePipeline(t0, 60);
    expect(rest).toHaveLength(0);
    expect(Object.keys(stage!.$set)).toEqual(["count", "resetAt"]);
    expect(JSON.stringify(stage)).toContain(at(60).toISOString());
  });
});

describe("rateLimitHeaders", () => {
  it("adds Retry-After only when blocked", () => {
    const okH = rateLimitHeaders(evaluateWindow({ count: 1, resetAt: at(42) }, 10, t0));
    expect(okH).toEqual({
      "RateLimit-Limit": "10",
      "RateLimit-Remaining": "9",
      "RateLimit-Reset": "42",
    });
    const blocked = rateLimitHeaders(evaluateWindow({ count: 11, resetAt: at(42) }, 10, t0));
    expect(blocked["Retry-After"]).toBe("42");
  });
});
