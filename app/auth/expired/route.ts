import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionStatus } from "@/lib/auth/server";

/**
 * Landing point for a revoked session (password changed elsewhere, account
 * deleted): the JWT is still signature-valid, so the proxy would keep
 * treating the browser as signed in. Drop the session cookie(s) and send the
 * user to the login page.
 *
 * Only clears cookies when the session really is revoked, so a cross-site
 * <img src="/auth/expired"> can't be used to sign a valid user out.
 */
const SESSION_COOKIE_RE = /^(__Secure-)?authjs\.session-token(\.\d+)?$/;

export async function GET(request: Request): Promise<Response> {
  const origin = new URL(request.url).origin;
  const status = await getSessionStatus();
  if (status !== "revoked") {
    const to = status === "ok" ? "/dashboard" : "/auth/login";
    return NextResponse.redirect(new URL(to, origin));
  }
  const jar = await cookies();
  for (const c of jar.getAll()) {
    if (SESSION_COOKIE_RE.test(c.name)) {
      jar.delete({
        name: c.name,
        path: "/",
        secure: c.name.startsWith("__Secure-"),
      });
    }
  }
  const res = NextResponse.redirect(new URL("/auth/login?expired=1", origin));
  res.headers.set("Cache-Control", "no-store");
  return res;
}
