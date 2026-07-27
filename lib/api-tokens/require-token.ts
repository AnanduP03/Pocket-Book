import "server-only";
import { hashToken } from "@/lib/api-tokens/token";
import {
  actionForMethod,
  scopeFor,
  type ScopeAction,
} from "@/lib/api-tokens/registry";
import {
  findApiTokenByHash,
  touchLastUsed,
} from "@/db/repositories/api-tokens";

/**
 * Bearer-token auth for the external `/api/v1/*` routes — the token-based
 * analogue of `requireUser()`. Unlike `requireUser` (which redirects to the
 * login page), this returns a result so route handlers can emit JSON errors
 * with the right HTTP status.
 */

export type RequireTokenResult =
  | { ok: true; userId: string; action: ScopeAction }
  | { ok: false; status: number; code: string; message: string };

function readBearer(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  const token = match?.[1];
  return token ? token.trim() : null;
}

/**
 * Resolve the caller for `resource`, requiring the scope implied by the
 * request method (GET → read, everything else → write).
 */
export async function requireToken(
  request: Request,
  resource: string,
): Promise<RequireTokenResult> {
  const raw = readBearer(request);
  if (!raw) {
    return {
      ok: false,
      status: 401,
      code: "NO_TOKEN",
      message: "Missing bearer token",
    };
  }

  const token = await findApiTokenByHash(hashToken(raw));
  if (!token) {
    return {
      ok: false,
      status: 401,
      code: "INVALID_TOKEN",
      message: "Invalid token",
    };
  }

  if (token.expiresAt && token.expiresAt.getTime() <= Date.now()) {
    return {
      ok: false,
      status: 401,
      code: "EXPIRED_TOKEN",
      message: "Token has expired",
    };
  }

  const action = actionForMethod(request.method);
  const required = scopeFor(resource, action);
  if (!token.scopes.includes(required)) {
    return {
      ok: false,
      status: 403,
      code: "INSUFFICIENT_SCOPE",
      message: `Token is missing the '${required}' scope`,
    };
  }

  // best-effort; do not await — never block the request on the stamp
  void touchLastUsed(token.id);

  return { ok: true, userId: token.userId, action };
}
