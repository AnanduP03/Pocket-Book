/**
 * Pure fixed-window math for `lib/rate-limit.ts`. The Mongo update pipeline
 * there (`windowUpdatePipeline`) and `nextWindow` below implement the same
 * rule, so the JS version is what the tests pin down.
 */

export type WindowState = { count: number; resetAt: Date };

export type RateLimitResult = {
  ok: boolean;
  limit: number;
  /** Requests left in the current window (never negative). */
  remaining: number;
  /** Seconds until the window resets; always >= 1 when `ok` is false. */
  retryAfterSec: number;
  resetAt: Date;
};

/** Apply one hit to the stored window (or start a new one if expired/missing). */
export function nextWindow(
  prev: WindowState | null,
  now: Date,
  windowSec: number,
): WindowState {
  if (prev && prev.resetAt.getTime() > now.getTime()) {
    return { count: prev.count + 1, resetAt: prev.resetAt };
  }
  return { count: 1, resetAt: new Date(now.getTime() + windowSec * 1000) };
}

export function evaluateWindow(
  state: WindowState,
  limit: number,
  now: Date,
): RateLimitResult {
  const retryAfterSec = Math.max(
    1,
    Math.ceil((state.resetAt.getTime() - now.getTime()) / 1000),
  );
  return {
    ok: state.count <= limit,
    limit,
    remaining: Math.max(0, limit - state.count),
    retryAfterSec,
    resetAt: state.resetAt,
  };
}

/**
 * Single-statement Mongo update pipeline equivalent of `nextWindow`: increments
 * a live window or atomically restarts an expired / missing one. Both `$cond`s
 * read the pre-update `resetAt`, so count and resetAt stay consistent.
 */
export function windowUpdatePipeline(now: Date, windowSec: number) {
  const live = { $gt: [{ $ifNull: ["$resetAt", new Date(0)] }, now] };
  return [
    {
      $set: {
        count: { $cond: [live, { $add: ["$count", 1] }, 1] },
        resetAt: {
          $cond: [live, "$resetAt", new Date(now.getTime() + windowSec * 1000)],
        },
      },
    },
  ];
}

/** Result used when the limiter's storage fails. */
export function storageFailureResult(
  limit: number,
  now: Date,
  failClosed: boolean,
): RateLimitResult {
  return failClosed
    ? {
        ok: false,
        limit,
        remaining: 0,
        retryAfterSec: 30,
        resetAt: new Date(now.getTime() + 30_000),
      }
    : { ok: true, limit, remaining: limit, retryAfterSec: 0, resetAt: now };
}

/** IETF draft `RateLimit-*` + `Retry-After` response headers. */
export function rateLimitHeaders(r: RateLimitResult): Record<string, string> {
  const reset = Math.max(0, r.retryAfterSec);
  const h: Record<string, string> = {
    "RateLimit-Limit": String(r.limit),
    "RateLimit-Remaining": String(r.remaining),
    "RateLimit-Reset": String(reset),
  };
  if (!r.ok) h["Retry-After"] = String(Math.max(1, reset));
  return h;
}
