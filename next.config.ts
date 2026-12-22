import type { NextConfig } from "next";

// The full nonce-based CSP (script-src 'nonce-…' 'strict-dynamic') is minted
// per request in proxy.ts (lib/auth/csp.ts). This static baseline covers the
// responses the proxy doesn't see (offline.html, icons, /_next/static) and is
// a strict subset of the proxy policy, so where both apply they agree.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // Reuse a visited dynamic page from the client router cache for 30s, so
    // tab hopping (Home ↔ Bills ↔ Spending) doesn't refetch every RSC payload.
    // Mutations still refresh: server actions call revalidatePath.
    staleTimes: { dynamic: 30 },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        // Screenshot-import OCR engine and model (scripts/copy-ocr-assets.mjs).
        // The folder is versioned, so a file never changes under its URL.
        source: "/ocr/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        // The browser must always revalidate the worker so updates ship promptly.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
