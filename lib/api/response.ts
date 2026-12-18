/**
 * Response helpers for the external REST API (`/api/v1/*`). Every response
 * uses the same envelope as server actions:
 *
 *   { ok: true,  data, page? }
 *   { ok: false, error: { code, message, field?, issues? } }
 *
 * Isomorphic (only the global `Response`), so the mapping logic is unit-tested.
 */

/** Bumped when the wire contract changes; sent on every API response. */
export const API_VERSION = "2026-12-18";

/** Closed set of error codes clients can switch on. */
export type ApiErrorCode =
  | "NO_TOKEN"
  | "INVALID_TOKEN"
  | "EXPIRED_TOKEN"
  | "INSUFFICIENT_SCOPE"
  | "RATE_LIMITED"
  | "BAD_JSON"
  | "VALIDATION"
  | "NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "PAYLOAD_TOO_LARGE"
  | "CONFLICT"
  | "INTERNAL";

export const API_ERROR_STATUS: Record<ApiErrorCode, number> = {
  NO_TOKEN: 401,
  INVALID_TOKEN: 401,
  EXPIRED_TOKEN: 401,
  INSUFFICIENT_SCOPE: 403,
  RATE_LIMITED: 429,
  BAD_JSON: 400,
  VALIDATION: 400,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  UNSUPPORTED_MEDIA_TYPE: 415,
  PAYLOAD_TOO_LARGE: 413,
  CONFLICT: 409,
  INTERNAL: 500,
};

export const API_ERROR_CODES = Object.keys(API_ERROR_STATUS) as ApiErrorCode[];

export type ApiIssue = { path: string; message: string };

export type ApiErrorBody = {
  ok: false;
  error: {
    code: ApiErrorCode;
    message: string;
    field?: string;
    issues?: ApiIssue[];
  };
};

export type ApiPage = { limit: number; nextCursor: string | null };

type HeaderInit = Record<string, string>;

export type ApiErrorOptions = {
  field?: string | undefined;
  issues?: ApiIssue[] | undefined;
  headers?: HeaderInit | undefined;
};

/** RFC 6750 challenge for a given auth failure. */
export function wwwAuthenticate(
  code: ApiErrorCode,
  scope?: string,
): string | null {
  const realm = 'Bearer realm="pocketbook"';
  switch (code) {
    case "NO_TOKEN":
      return realm;
    case "INVALID_TOKEN":
      return `${realm}, error="invalid_token", error_description="The access token is invalid"`;
    case "EXPIRED_TOKEN":
      return `${realm}, error="invalid_token", error_description="The access token expired"`;
    case "INSUFFICIENT_SCOPE":
      return `${realm}, error="insufficient_scope"${scope ? `, scope="${scope}"` : ""}`;
    default:
      return null;
  }
}

export function apiErrorBody(
  code: ApiErrorCode,
  message: string,
  opts: Pick<ApiErrorOptions, "field" | "issues"> = {},
): ApiErrorBody {
  const error: ApiErrorBody["error"] = { code, message };
  if (opts.field) error.field = opts.field;
  if (opts.issues?.length) error.issues = opts.issues;
  return { ok: false, error };
}

export function apiError(
  code: ApiErrorCode,
  message: string,
  opts: ApiErrorOptions = {},
): Response {
  const headers = new Headers(opts.headers);
  const challenge = wwwAuthenticate(code);
  if (challenge && !headers.has("WWW-Authenticate")) {
    headers.set("WWW-Authenticate", challenge);
  }
  return Response.json(apiErrorBody(code, message, opts), {
    status: API_ERROR_STATUS[code],
    headers,
  });
}

export function apiOk<T>(
  data: T,
  opts: { status?: number; page?: ApiPage; headers?: HeaderInit } = {},
): Response {
  const body = opts.page
    ? { ok: true as const, data, page: opts.page }
    : { ok: true as const, data };
  return Response.json(body, {
    status: opts.status ?? 200,
    headers: opts.headers ?? {},
  });
}

export function apiNoContent(headers?: HeaderInit): Response {
  return new Response(null, { status: 204, headers: headers ?? {} });
}

/** Zod issues → `{ field, issues, message }` for a VALIDATION error. */
export function validationDetails(error: {
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>;
}): { message: string; field?: string; issues: ApiIssue[] } {
  const issues = error.issues.map((i) => ({
    path: i.path.map(String).join("."),
    message: i.message,
  }));
  const first = issues[0];
  if (!first) return { message: "Invalid input", issues };
  const top = first.path.split(".")[0];
  return {
    message: first.path ? `${first.path}: ${first.message}` : first.message,
    ...(top ? { field: top } : {}),
    issues,
  };
}

export function apiValidationError(
  error: Parameters<typeof validationDetails>[0],
  headers?: HeaderInit,
): Response {
  const d = validationDetails(error);
  return apiError("VALIDATION", d.message, {
    field: d.field,
    issues: d.issues,
    headers,
  });
}

/** JSON 405 with the `Allow` header (Next's default 405 has no body). */
export function methodNotAllowed(allow: readonly string[]): Response {
  return apiError(
    "METHOD_NOT_ALLOWED",
    `Method not allowed. Allowed: ${allow.join(", ")}`,
    { headers: { Allow: allow.join(", ") } },
  );
}

/** `Date` → `YYYY-MM-DD` (UTC calendar date, matching storage). */
export function toApiDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}
