/**
 * Trusted client-IP extraction for rate limiting. Isomorphic and pure.
 *
 * Order of trust:
 *   1. `x-vercel-forwarded-for` — set by Vercel's edge; clients cannot forge it.
 *   2. `x-real-ip` — set by the platform / reverse proxy.
 *   3. `x-forwarded-for` — every hop appends the address it saw, so only the
 *      right-most entries were written by infrastructure we trust. With N
 *      trusted proxies in front of the app, the client is the N-th entry from
 *      the right. The left-most entry is attacker-controlled and is never used
 *      unless it is also the N-th from the right.
 *
 * `TRUSTED_PROXY_HOPS` (default 1) sets N.
 */

const IP_RE = /^[0-9a-fA-F:.]{2,45}$/;

export const UNKNOWN_IP = "unknown";

export function trustedProxyHops(
  raw: string | undefined = typeof process !== "undefined"
    ? process.env.TRUSTED_PROXY_HOPS
    : undefined,
): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : 1;
}

function clean(value: string | null | undefined): string | null {
  if (!value) return null;
  let v = value.trim();
  // "[2001:db8::1]:443" → "2001:db8::1"; "203.0.113.9:5000" → "203.0.113.9"
  const bracketed = /^\[([^\]]+)\](?::\d+)?$/.exec(v);
  if (bracketed?.[1]) v = bracketed[1];
  else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(v)) v = v.replace(/:\d+$/, "");
  return IP_RE.test(v) ? v.toLowerCase() : null;
}

/** Pick the client hop from an `x-forwarded-for` list given N trusted proxies. */
export function pickForwardedFor(header: string, hops: number): string | null {
  const parts = header
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const idx = Math.max(0, parts.length - hops);
  return clean(parts[idx]);
}

export function clientIp(
  headers: Pick<Headers, "get">,
  hops: number = trustedProxyHops(),
): string {
  const vercel = headers.get("x-vercel-forwarded-for");
  if (vercel) {
    const v = clean(vercel.split(",")[0]);
    if (v) return v;
  }
  const real = clean(headers.get("x-real-ip"));
  if (real) return real;
  const fwd = headers.get("x-forwarded-for");
  if (fwd) {
    const v = pickForwardedFor(fwd, hops);
    if (v) return v;
  }
  return UNKNOWN_IP;
}
