import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";
import { buildCsp, createNonce } from "@/lib/auth/csp";

/**
 * Edge gate for every page/API request:
 *   1. `authConfig.callbacks.authorized` redirects anonymous users to login
 *      (JWT signature/expiry only — DB-backed checks happen in requireUser()).
 *   2. For allowed requests, mint a per-request CSP nonce. Next.js reads it
 *      from the request's Content-Security-Policy header and stamps it on its
 *      own scripts; `x-nonce` exposes it to the root layout (next-themes).
 *   3. `x-pb-session` tells the service worker whether a page was rendered for
 *      a signed-in user, so it only caches authenticated pages while a
 *      session exists (it can't read the httpOnly cookie itself).
 */
const { auth } = NextAuth(authConfig);

export default auth((request) => {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/api/")) return NextResponse.next();

  const nonce = createNonce();
  const csp = buildCsp(nonce, process.env.NODE_ENV === "development");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("x-pb-session", request.auth?.user ? "1" : "0");
  return response;
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|icon|apple-icon|sw.js|offline.html|workbox-|ocr/|shortcuts/|splash/|opengraph-image).*)",
  ],
};
