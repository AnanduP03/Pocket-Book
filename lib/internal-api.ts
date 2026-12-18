/**
 * Client helper for the session-authenticated read endpoints under
 * `/api/internal/*`. GET requests (unlike server actions, which Next runs
 * one at a time per client) can run in parallel and be aborted by TanStack
 * Query when a filter changes. Isomorphic, no server imports.
 */

/** ISO-8601 timestamps the JSON wire turned into strings. */
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

/**
 * Restore `Date`s for the given keys (any depth), so data matches what the
 * server action used to return.
 */
export function reviveDates<T>(value: T, keys: ReadonlySet<string>): T {
  if (Array.isArray(value)) {
    return value.map((v) => reviveDates(v, keys)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] =
        keys.has(k) && typeof v === "string" && ISO_RE.test(v)
          ? new Date(v)
          : reviveDates(v, keys);
    }
    return out as T;
  }
  return value;
}

export class InternalApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "InternalApiError";
  }
}

/** Build `?a=1&b=x` from defined, non-empty values (arrays joined by ","). */
export function toQuery(params: Record<string, unknown>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined || v === "") continue;
    if (Array.isArray(v)) {
      if (v.length > 0) sp.set(k, v.join(","));
    } else sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export async function getInternal<T>(
  path: string,
  opts: { signal?: AbortSignal | undefined; dateKeys?: ReadonlySet<string> } = {},
): Promise<T> {
  const res = await fetch(path, {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
    headers: { accept: "application/json" },
    ...(opts.signal ? { signal: opts.signal } : {}),
  });
  const type = res.headers.get("content-type") ?? "";
  // A signed-out request is redirected to the login page (HTML).
  if (res.redirected || !type.includes("application/json")) {
    throw new InternalApiError("UNAUTHENTICATED", "Your session has expired.", 401);
  }
  const body = (await res.json()) as
    | { ok: true; data: T }
    | { ok: false; error: { code: string; message: string } };
  if (!body.ok) {
    throw new InternalApiError(body.error.code, body.error.message, res.status);
  }
  return opts.dateKeys ? reviveDates(body.data, opts.dateKeys) : body.data;
}
