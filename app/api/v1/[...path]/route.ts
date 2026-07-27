/**
 * Catch-all for unmatched `/api/v1/*` paths. Without this, a typo'd endpoint
 * (e.g. /api/v1/variables) falls through to the app's HTML 404 page, which is
 * confusing for an API client. Exact routes like /api/v1/variable take
 * precedence over this dynamic segment, so only genuinely unknown paths land
 * here — and they get JSON, consistent with the rest of the API.
 */

function notFound(): Response {
  return Response.json(
    {
      ok: false,
      error: { code: "NOT_FOUND", message: "Unknown API endpoint" },
    },
    { status: 404 },
  );
}

export const GET = notFound;
export const POST = notFound;
export const PUT = notFound;
export const PATCH = notFound;
export const DELETE = notFound;
