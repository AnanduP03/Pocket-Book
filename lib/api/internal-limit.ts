import "server-only";
import { consumeRateLimit } from "@/lib/rate-limit";

/**
 * Per-user limits for the session-authenticated internal GET routes.
 * Generous: debounced typing makes ~1 request per word, and a filter change
 * fetches list + summary. They exist so a runaway script (or a stolen
 * session cookie) can't hammer the database. Fails open on limiter storage
 * errors: these are reads of the user's own data.
 */
const LIMITS = {
  search: { limit: 60, windowSec: 60 },
  variable: { limit: 180, windowSec: 60 },
} as const;

export async function limitInternal(
  userId: string,
  bucket: keyof typeof LIMITS,
  headers: HeadersInit,
): Promise<Response | null> {
  const { limit, windowSec } = LIMITS[bucket];
  const res = await consumeRateLimit(`internal:${bucket}:${userId}`, limit, windowSec);
  if (res.ok) return null;
  return Response.json(
    {
      ok: false,
      error: { code: "RATE_LIMITED", message: "Too many requests. Wait a moment and try again." },
    },
    {
      status: 429,
      headers: { ...Object.fromEntries(new Headers(headers)), "Retry-After": String(res.retryAfterSec) },
    },
  );
}
