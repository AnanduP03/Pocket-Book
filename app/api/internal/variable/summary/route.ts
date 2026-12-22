import { getCurrentUser } from "@/lib/auth/server";
import { limitInternal } from "@/lib/api/internal-limit";
import { fetchVariableRangeSummary } from "@/features/variable/actions";
import { filtersFromSearch, NO_STORE } from "../params";

export const dynamic = "force-dynamic";

/** Session-authenticated read for the /variable summary card + trend. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json(
      { ok: false, error: { code: "UNAUTHENTICATED", message: "Sign in again." } },
      { status: 401, headers: NO_STORE },
    );
  }
  const limited = await limitInternal(user.id, "variable", NO_STORE);
  if (limited) return limited;
  const filters = filtersFromSearch(new URL(request.url).searchParams);
  const data = await fetchVariableRangeSummary(filters);
  return Response.json({ ok: true, data }, { headers: NO_STORE });
}
