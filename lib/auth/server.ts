import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { cache } from "react";
import { SESSION_EXPIRED_PATH } from "@/auth.config";
import { getSessionState } from "@/db/repositories/users";

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
};

type SessionCheck =
  | { status: "anonymous" }
  | { status: "revoked" }
  | { status: "ok"; user: CurrentUser };

/**
 * Resolve the JWT session *and* confirm it is still valid against the DB:
 * the user must exist and the token's session version must match the user's
 * current one (bumped on password change / "sign out everywhere"). Runs in the
 * node runtime — the edge proxy can only check the JWT signature.
 * Memoized per request, so layouts, pages and actions share one lookup.
 */
const checkSession = cache(async (): Promise<SessionCheck> => {
  const session = await auth();
  if (!session?.user?.id) return { status: "anonymous" };
  // A storage error propagates (error boundary) rather than letting an
  // unverified session through; every page needs the DB anyway.
  const state = await getSessionState(session.user.id);
  if (!state || state.sessionVersion !== (session.sessionVersion ?? 0)) {
    return { status: "revoked" };
  }
  return {
    status: "ok",
    user: {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
    },
  };
});

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const s = await checkSession();
  return s.status === "ok" ? s.user : null;
});

export async function requireUser(): Promise<CurrentUser> {
  const s = await checkSession();
  if (s.status === "ok") return s.user;
  // A revoked session still has a signature-valid cookie, so the proxy would
  // bounce /auth/login back to /dashboard. Clear it first.
  redirect(s.status === "revoked" ? SESSION_EXPIRED_PATH : "/auth/login");
}

/**
 * "anonymous" (no JWT), "revoked" (a signature-valid JWT the DB no longer
 * honours) or "ok".
 */
export async function getSessionStatus(): Promise<SessionCheck["status"]> {
  return (await checkSession()).status;
}
