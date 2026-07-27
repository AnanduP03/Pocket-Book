import { requireToken } from "@/lib/api-tokens/require-token";
import { variableApiInputSchema } from "@/features/variable/schema";
import { createVariable, listVariable } from "@/db/repositories/variable";
import { getCategoryById } from "@/db/repositories/categories";

/**
 * External REST endpoint for variable expenses, authenticated by a Personal
 * Access Token (see `Settings → API tokens`). Reads the Authorization header,
 * so it is always dynamic — never cached.
 *
 *   GET  /api/v1/variable   → scope variable:read   → list recent expenses
 *   POST /api/v1/variable   → scope variable:write  → create an expense
 */

const RESOURCE = "variable";

function fail(status: number, code: string, message: string): Response {
  return Response.json({ ok: false, error: { code, message } }, { status });
}

export async function POST(request: Request): Promise<Response> {
  const auth = await requireToken(request, RESOURCE);
  if (!auth.ok) return fail(auth.status, auth.code, auth.message);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return fail(400, "BAD_JSON", "Request body must be valid JSON");
  }

  const parsed = variableApiInputSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const field =
      typeof first?.path[0] === "string" ? first.path[0] : undefined;
    return fail(
      400,
      "VALIDATION",
      field
        ? `${field}: ${first?.message}`
        : (first?.message ?? "Invalid input"),
    );
  }

  // Confirm the category exists and belongs to this user (clean 400 rather
  // than persisting an orphaned reference).
  const category = await getCategoryById(auth.userId, parsed.data.categoryId);
  if (!category) return fail(400, "VALIDATION", "categoryId: not found");

  try {
    const created = await createVariable(auth.userId, {
      amountPaise: parsed.data.amountPaise,
      categoryId: parsed.data.categoryId,
      date: parsed.data.date,
      currency: parsed.data.currency,
      note: parsed.data.note,
      tags: parsed.data.tags,
    });
    return Response.json({ ok: true, data: created }, { status: 201 });
  } catch {
    return fail(500, "UNKNOWN", "Failed to create expense");
  }
}

export async function GET(request: Request): Promise<Response> {
  const auth = await requireToken(request, RESOURCE);
  if (!auth.ok) return fail(auth.status, auth.code, auth.message);

  const url = new URL(request.url);
  const limit = Math.min(
    200,
    Math.max(1, Number(url.searchParams.get("limit")) || 50),
  );
  const skip = Math.max(0, Number(url.searchParams.get("skip")) || 0);

  try {
    const items = await listVariable(auth.userId, { limit, skip });
    return Response.json({ ok: true, data: items });
  } catch {
    return fail(500, "UNKNOWN", "Failed to list expenses");
  }
}
