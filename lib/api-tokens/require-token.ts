import "server-only";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { hashToken } from "@/lib/api-tokens/token";
import {
  actionForMethod,
  scopeFor,
  type ApiResourceKey,
  type ScopeAction,
} from "@/lib/api-tokens/registry";
import { findApiTokenByHash } from "@/db/repositories/api-tokens";
import { ApiToken } from "@/db/models/ApiToken";
import { connectDb } from "@/db/client";
import type { ApiErrorCode } from "@/lib/api/response";
import { rateLimitHeaders, type RateLimitResult } from "@/lib/api/rate-window";

/**
 * Bearer-token auth for the external `/api/v1/*` routes — the token-based
 * analogue of `requireUser()`. Returns a result (never throws for auth
 * failures) so route handlers can emit JSON errors with the right status and
 * headers (`WWW-Authenticate`, `Retry-After`, `RateLimit-*`).
 *
 * Rate limiting:
 *   - per token (after lookup): `TOKEN_LIMIT` requests / `TOKEN_WINDOW_SEC`;
 *   - per client IP, only for unknown/expired tokens, so a guessing client is
 *     cut off without one noisy integration throttling everyone behind a NAT.
 */

const TOKEN_LIMIT = 120;
const TOKEN_WINDOW_SEC = 60;
const BAD_TOKEN_IP_LIMIT = 20;
const BAD_TOKEN_IP_WINDOW_SEC = 10 * 60;
/** Don't rewrite `lastUsedAt` more often than this per token. */
const TOUCH_INTERVAL_MS = 60_000;

export type RequireTokenResult =
  | {
      ok: true;
      userId: string;
      tokenId: string;
      action: ScopeAction;
      /** `RateLimit-*` headers to attach to the successful response. */
      headers: Record<string, string>;
    }
  | {
      ok: false;
      code: ApiErrorCode;
      message: string;
      headers: Record<string, string>;
    };

function readBearer(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header.trim());
  const token = match?.[1];
  return token && token.length <= 200 ? token : null;
}

function rateLimited(r: RateLimitResult): RequireTokenResult {
  return {
    ok: false,
    code: "RATE_LIMITED",
    message: `Too many requests. Retry in ${r.retryAfterSec}s`,
    headers: rateLimitHeaders(r),
  };
}

/** Count a bad-token attempt against the caller's IP; 429 once over. */
async function badToken(
  request: Request,
  code: ApiErrorCode,
  message: string,
): Promise<RequireTokenResult> {
  const r = await consumeRateLimit(
    `api:badtoken:ip:${clientIp(request.headers)}`,
    BAD_TOKEN_IP_LIMIT,
    BAD_TOKEN_IP_WINDOW_SEC,
  );
  if (!r.ok) return rateLimited(r);
  return { ok: false, code, message, headers: {} };
}

// Per-instance memo so a busy token doesn't even issue the conditional write.
const lastTouched = new Map<string, number>();

/**
 * Stamp `lastUsedAt` at most once a minute per token. The filter makes the
 * write a no-op across instances too; failures are swallowed.
 * (Lives here rather than in db/repositories/api-tokens.ts because that
 * repo's `touchLastUsed` is unconditional; candidate to move there.)
 */
function touchIfStale(tokenId: string): void {
  const now = Date.now();
  const prev = lastTouched.get(tokenId);
  if (prev !== undefined && now - prev < TOUCH_INTERVAL_MS) return;
  lastTouched.set(tokenId, now);
  if (lastTouched.size > 5_000) lastTouched.clear();
  void (async () => {
    try {
      await connectDb();
      await ApiToken.updateOne(
        {
          _id: tokenId,
          $or: [
            { lastUsedAt: null },
            { lastUsedAt: { $lt: new Date(now - TOUCH_INTERVAL_MS) } },
          ],
        },
        { $set: { lastUsedAt: new Date(now) } },
      ).exec();
    } catch {
      // best-effort; never block or fail the request on this
    }
  })();
}

/**
 * Resolve the caller for `resource`, requiring the scope implied by the
 * request method (GET → read, everything else → write).
 */
export async function requireToken(
  request: Request,
  resource: ApiResourceKey,
): Promise<RequireTokenResult> {
  const raw = readBearer(request);
  if (!raw) {
    return {
      ok: false,
      code: "NO_TOKEN",
      message: "Missing bearer token (Authorization: Bearer <token>)",
      headers: {},
    };
  }

  const token = await findApiTokenByHash(hashToken(raw));
  if (!token) return badToken(request, "INVALID_TOKEN", "Invalid token");
  if (token.expiresAt && token.expiresAt.getTime() <= Date.now()) {
    return badToken(request, "EXPIRED_TOKEN", "Token has expired");
  }

  const limit = await consumeRateLimit(
    `api:token:${token.id}`,
    TOKEN_LIMIT,
    TOKEN_WINDOW_SEC,
  );
  if (!limit.ok) return rateLimited(limit);
  const headers = rateLimitHeaders(limit);

  const action = actionForMethod(request.method);
  const required = scopeFor(resource, action);
  if (!token.scopes.includes(required)) {
    return {
      ok: false,
      code: "INSUFFICIENT_SCOPE",
      message: `Token is missing the '${required}' scope`,
      headers: {
        ...headers,
        "WWW-Authenticate": `Bearer realm="pocketbook", error="insufficient_scope", scope="${required}"`,
      },
    };
  }

  touchIfStale(token.id);

  return { ok: true, userId: token.userId, tokenId: token.id, action, headers };
}
