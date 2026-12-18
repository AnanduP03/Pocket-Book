/**
 * Content-Security-Policy for HTML responses, built per request in proxy.ts.
 * Pure and runtime-agnostic (Web Crypto only).
 *
 * script-src: nonce + 'strict-dynamic'. Next.js applies the nonce to its own
 * bootstrap/inline scripts; scripts those load (chunks, Speed Insights) are
 * trusted transitively. 'self' is a fallback for CSP2-only browsers, which
 * ignore 'strict-dynamic'.
 *
 * style-src: 'self' 'unsafe-inline'. React SSR emits `style="…"` attributes
 * (Radix, Recharts, inline CSS vars) that a nonce can't cover, and adding a
 * nonce would make browsers ignore 'unsafe-inline'. Injected CSS can't run
 * code, so this keeps the XSS protection where it matters (scripts).
 */

export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function buildCsp(nonce: string, isDev = false): string {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      // React dev tooling reconstructs stacks with eval; never in production.
      ...(isDev ? ["'unsafe-eval'"] : []),
    ],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "blob:", "data:"],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", ...(isDev ? ["ws:", "wss:"] : [])],
    "worker-src": ["'self'"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  // No upgrade-insecure-requests: HSTS already forces https in production,
  // and the directive breaks `next start` over plain http on localhost.
  return Object.entries(directives)
    .map(([k, v]) => `${k} ${v.join(" ")}`)
    .join("; ");
}
