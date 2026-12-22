"use client";

/**
 * Sign out, but first ask the service worker to drop its caches so that
 * cached HTML / static responses from the previous session can't leak to
 * a different user (or back to the same user expecting a fresh state).
 *
 * Talks to the Auth.js endpoints directly (CSRF token, then POST signout),
 * the same requests `signOut` from `next-auth/react` makes, without pulling
 * that client bundle into the app shell. Then a full page load, which drops
 * every bit of in-memory state (React Query and router caches) from the old
 * session.
 *
 * Returns false if the server couldn't end the session; the page stays put.
 */
export async function signOutAndClearCaches(callbackUrl = "/auth/login"): Promise<boolean> {
  if (
    typeof navigator !== "undefined" &&
    "serviceWorker" in navigator &&
    navigator.serviceWorker.controller
  ) {
    navigator.serviceWorker.controller.postMessage({ type: "CLEAR_CACHES" });
  }
  try {
    const csrfRes = await fetch("/api/auth/csrf", { cache: "no-store" });
    if (!csrfRes.ok) return false;
    const { csrfToken } = (await csrfRes.json()) as { csrfToken?: string };
    if (!csrfToken) return false;

    const res = await fetch("/api/auth/signout", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "X-Auth-Return-Redirect": "1",
      },
      body: new URLSearchParams({ csrfToken, callbackUrl }),
    });
    if (!res.ok) return false;
    // Auth.js answers 200 even when it refuses (e.g. a stale CSRF token) and
    // reports the failure as an `error` query param on the returned URL.
    const { url } = (await res.json()) as { url?: string };
    if (!url || new URL(url, window.location.origin).searchParams.has("error")) return false;
  } catch {
    return false;
  }
  window.location.assign(callbackUrl);
  return true;
}
