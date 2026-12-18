import { withPublicApi } from "@/lib/api/handler";
import { apiError } from "@/lib/api/response";

/**
 * Catch-all for unmatched `/api/v1/*` paths. Without this, a typo'd endpoint
 * (e.g. /api/v1/variables) falls through to the app's HTML 404 page, which is
 * confusing for an API client. Exact routes like /api/v1/variable take
 * precedence over this dynamic segment, so only genuinely unknown paths land
 * here — and they get JSON, consistent with the rest of the API.
 */

const notFound = withPublicApi(() =>
  apiError(
    "NOT_FOUND",
    "Unknown API endpoint. See /api/v1/openapi.json for the API surface.",
  ),
);

export {
  notFound as GET,
  notFound as POST,
  notFound as PUT,
  notFound as PATCH,
  notFound as DELETE,
};
