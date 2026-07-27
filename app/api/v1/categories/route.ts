import { requireToken } from "@/lib/api-tokens/require-token";
import { listCategories } from "@/db/repositories/categories";

/**
 * External REST endpoint for categories, authenticated by a Personal Access
 * Token. Read-only — categories are created inside the app. Handy for looking
 * up a `categoryId` before logging a variable expense.
 *
 *   GET /api/v1/categories[?type=Fixed|Variable] → scope categories:read
 */

function fail(status: number, code: string, message: string): Response {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

export async function GET(request: Request): Promise<Response> {
  const auth = await requireToken(request, "categories");
  if (!auth.ok) return fail(auth.status, auth.code, auth.message);

  const typeParam = new URL(request.url).searchParams.get("type");
  const type =
    typeParam === "Fixed" || typeParam === "Variable" ? typeParam : undefined;

  try {
    const items = await listCategories(auth.userId, type ? { type } : {});
    return Response.json({ ok: true, data: items });
  } catch {
    return fail(500, "UNKNOWN", "Failed to list categories");
  }
}
