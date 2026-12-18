import { withPublicApi } from "@/lib/api/handler";
import { methodNotAllowed } from "@/lib/api/response";
import { buildOpenApi } from "@/lib/api/openapi";

/**
 * GET /api/v1/openapi.json — machine-readable contract generated from
 * lib/api-tokens/registry.ts. Public: it describes the surface, not data.
 */

let cached: Record<string, unknown> | null = null;

export const GET = withPublicApi((request) => {
  cached ??= buildOpenApi();
  const doc = { ...cached, servers: [{ url: new URL(request.url).origin }] };
  return Response.json(doc);
});

// Not a token-scoped resource, so it isn't in the registry's endpoint list.
const notAllowed = withPublicApi(() => methodNotAllowed(["GET"]));
export {
  notAllowed as POST,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
};
