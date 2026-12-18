/**
 * Shared server-action result contract. Actions never throw: they return
 * `ActionResult<T>`. Import from here instead of redefining per feature.
 * Isomorphic on purpose (no server-only imports) so clients can use the types.
 */

export type Ok<T> = { ok: true; data: T };
export type Fail = {
  ok: false;
  error: { code: string; message: string; field?: string | undefined };
};
export type ActionResult<T> = Ok<T> | Fail;

export function ok<T>(data: T): Ok<T> {
  return { ok: true, data };
}

export function fail(code: string, message: string, field?: string): Fail {
  return { ok: false, error: { code, message, field } };
}

/** First zod issue -> VALIDATION failure. */
export function fromValidation(error: {
  issues: { path: PropertyKey[]; message: string }[];
}): Fail {
  const first = error.issues[0];
  return fail(
    "VALIDATION",
    first?.message ?? "Invalid input",
    typeof first?.path[0] === "string" ? first.path[0] : undefined,
  );
}

/**
 * Map an unknown thrown error to a safe failure. Known Mongo/Mongoose error
 * shapes get a stable code; the raw message is logged server-side and never
 * returned to the client.
 */
export function fromUnknown(err: unknown): Fail {
  const e = err as { code?: unknown; name?: unknown } | null;
  if (e && typeof e === "object") {
    if (e.code === 11000) {
      return fail("CONFLICT", "That already exists.");
    }
    if (e.name === "CastError") {
      return fail("NOT_FOUND", "Item not found.");
    }
    if (e.name === "ValidationError") {
      return fail("VALIDATION", "Some fields are invalid.");
    }
  }
  console.error("[action] unexpected error", err);
  return fail("UNKNOWN", "Something went wrong. Please try again.");
}

/** 24-char hex ObjectId string check, for validating ids from clients. */
export const OBJECT_ID_RE = /^[0-9a-f]{24}$/i;
export function isObjectId(v: unknown): v is string {
  return typeof v === "string" && OBJECT_ID_RE.test(v);
}
