import "server-only";
import { requireToken } from "@/lib/api-tokens/require-token";
import { allowedMethods, type ApiResourceKey } from "@/lib/api-tokens/registry";
import {
  API_VERSION,
  apiError,
  methodNotAllowed,
} from "@/lib/api/response";

/**
 * Shared wrapper for `/api/v1/*` route handlers:
 *   - assigns an `X-Request-Id` (echoes a sane inbound one) and logs
 *     unexpected errors with it, answering a generic 500;
 *   - authenticates the bearer token for `resource` (scope from the method);
 *   - stamps `Pocketbook-API-Version`, `Cache-Control: no-store` and the
 *     token's `RateLimit-*` headers on every response.
 */

export type ApiContext<P = Record<string, string>> = {
  userId: string;
  requestId: string;
  params: P;
};

type RouteCtx<P> = { params: Promise<P> };

const REQUEST_ID_RE = /^[A-Za-z0-9._-]{8,64}$/;

function requestIdFor(request: Request): string {
  const inbound = request.headers.get("x-request-id");
  return inbound && REQUEST_ID_RE.test(inbound) ? inbound : crypto.randomUUID();
}

export function finalize(
  res: Response,
  requestId: string,
  extra: Record<string, string> = {},
): Response {
  // Response.json / new Response headers are mutable; redirects aren't used here.
  for (const [k, v] of Object.entries(extra)) {
    if (!res.headers.has(k)) res.headers.set(k, v);
  }
  res.headers.set("X-Request-Id", requestId);
  res.headers.set("Pocketbook-API-Version", API_VERSION);
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export function withApi<P = Record<string, string>>(
  resource: ApiResourceKey,
  handler: (request: Request, ctx: ApiContext<P>) => Promise<Response>,
) {
  return async (request: Request, route: RouteCtx<P>): Promise<Response> => {
    const requestId = requestIdFor(request);
    try {
      const auth = await requireToken(request, resource);
      if (!auth.ok) {
        return finalize(
          apiError(auth.code, auth.message, { headers: auth.headers }),
          requestId,
        );
      }
      const params = route?.params ? await route.params : ({} as P);
      const res = await handler(request, {
        userId: auth.userId,
        requestId,
        params,
      });
      return finalize(res, requestId, auth.headers);
    } catch (err) {
      console.error(
        `[api] ${request.method} ${new URL(request.url).pathname} failed (request ${requestId})`,
        err,
      );
      return finalize(
        apiError("INTERNAL", `Internal error. Reference: ${requestId}`),
        requestId,
      );
    }
  };
}

/** Unauthenticated wrapper (catch-all 404, OpenAPI doc, 405s). */
export function withPublicApi(
  handler: (request: Request) => Response | Promise<Response>,
) {
  return async (request: Request): Promise<Response> => {
    const requestId = requestIdFor(request);
    try {
      return finalize(await handler(request), requestId);
    } catch (err) {
      console.error(`[api] public route failed (request ${requestId})`, err);
      return finalize(
        apiError("INTERNAL", `Internal error. Reference: ${requestId}`),
        requestId,
      );
    }
  };
}

/**
 * JSON 405 for methods a path doesn't register; `Allow` comes from the
 * registry. Export it from a route as each unsupported method.
 */
export function notAllowedHandler(path: string) {
  const allow = allowedMethods(path);
  return withPublicApi(() => methodNotAllowed(allow));
}
