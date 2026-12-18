import "server-only";
import { RateLimit } from "@/db/models/RateLimit";
import { connectDb } from "@/db/client";
import {
  evaluateWindow,
  storageFailureResult,
  windowUpdatePipeline,
  type RateLimitResult,
} from "@/lib/api/rate-window";

export type { RateLimitResult } from "@/lib/api/rate-window";
export { clientIp } from "@/lib/api/client-ip";

export type RateLimitOptions = {
  /**
   * When the limiter's own storage errors: `false` (default) lets the request
   * through so a Mongo blip doesn't lock users out of their data; `true`
   * rejects it. Use `true` for credential endpoints (login/signup), where an
   * attacker who can degrade the limiter must not get unlimited guesses.
   */
  failClosed?: boolean;
};

/**
 * Fixed-window rate limiter backed by MongoDB, so it holds across serverless
 * instances. One atomic upsert per hit: the update pipeline either increments
 * a live window or restarts an expired one, so concurrent requests can't race
 * a separate "read then reset" step.
 */
export async function consumeRateLimit(
  key: string,
  limit: number,
  windowSec: number,
  opts: RateLimitOptions = {},
): Promise<RateLimitResult> {
  const now = new Date();
  try {
    await connectDb();
    const run = () =>
      RateLimit.findOneAndUpdate({ key }, windowUpdatePipeline(now, windowSec), {
        upsert: true,
        returnDocument: "after",
        updatePipeline: true,
      })
        .lean()
        .exec();
    let doc;
    try {
      doc = await run();
    } catch (err) {
      // Two first-hits racing the upsert: one loses on the unique key. The
      // document exists now, so a single retry takes the update path.
      if ((err as { code?: number } | null)?.code !== 11000) throw err;
      doc = await run();
    }
    if (!doc) throw new Error("rate limit upsert returned no document");
    return evaluateWindow(
      { count: doc.count, resetAt: doc.resetAt },
      limit,
      now,
    );
  } catch (err) {
    console.error("[rate-limit] storage error", key.split(":")[0], err);
    return storageFailureResult(limit, now, opts.failClosed ?? false);
  }
}
