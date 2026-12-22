import { getCurrentUser } from "@/lib/auth/server";
import { limitInternal } from "@/lib/api/internal-limit";
import { searchAll } from "@/features/search/queries";
import { NO_STORE } from "../variable/params";

export const dynamic = "force-dynamic";

/** Session-authenticated global search over the signed-in user's records. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json(
      { ok: false, error: { code: "UNAUTHENTICATED", message: "Sign in again." } },
      { status: 401, headers: NO_STORE },
    );
  }
  const limited = await limitInternal(user.id, "search", NO_STORE);
  if (limited) return limited;
  const q = new URL(request.url).searchParams.get("q") ?? "";
  try {
    const data = await searchAll(user.id, q);
    return Response.json({ ok: true, data }, { headers: NO_STORE });
  } catch (err) {
    console.error("[search] failed", err);
    return Response.json(
      { ok: false, error: { code: "SEARCH_FAILED", message: "Search isn't available right now." } },
      { status: 500, headers: NO_STORE },
    );
  }
}
