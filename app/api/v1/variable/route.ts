import {
  createVariableIdempotent,
  listVariablePage,
} from "@/db/repositories/variable";
import { getSettings } from "@/db/repositories/settings";
import { currencyMismatch } from "@/features/shared/currency";
import { getCategoryById } from "@/db/repositories/categories";
import {
  decodeVariableCursor,
  type VariableCursor,
} from "@/features/variable/lib/cursor";
import { notAllowedHandler, withApi } from "@/lib/api/handler";
import { readJsonBody } from "@/lib/api/body";
import { apiError, apiOk, apiValidationError } from "@/lib/api/response";
import {
  MAX_BODY_BYTES,
  idempotencyKeyHeader,
  searchParamsToObject,
  variableCreateBody,
  variableListQuery,
} from "@/lib/api/schemas";
import { serializeVariable } from "@/lib/api/serialize";
import { refreshDashboard } from "@/lib/revalidate";

/**
 * External REST endpoint for variable expenses, authenticated by a Personal
 * Access Token (see `Settings → API tokens`). Contract: lib/api-tokens/registry.ts.
 *
 *   GET  /api/v1/variable   → scope variable:read   → keyset-paginated list
 *   POST /api/v1/variable   → scope variable:write  → create (Idempotency-Key)
 */

const PATH = "/api/v1/variable";

export const GET = withApi("variable", async (request, { userId }) => {
  const parsed = variableListQuery.safeParse(
    searchParamsToObject(new URL(request.url).searchParams),
  );
  if (!parsed.success) return apiValidationError(parsed.error);
  const q = parsed.data;

  let before: VariableCursor | undefined;
  if (q.cursor !== undefined) {
    const decoded = decodeVariableCursor(q.cursor);
    if (!decoded) {
      return apiError("VALIDATION", "cursor: Invalid cursor", {
        field: "cursor",
      });
    }
    before = decoded;
  }

  const { items, nextCursor } = await listVariablePage(userId, {
    limit: q.limit,
    ...(q.from ? { start: q.from } : {}),
    ...(q.to ? { end: q.to } : {}),
    ...(q.categoryId ? { categoryIds: [q.categoryId] } : {}),
    ...(q.q ? { text: q.q } : {}),
    before,
  });
  return apiOk(items.map(serializeVariable), {
    page: { limit: q.limit, nextCursor },
  });
});

export const POST = withApi("variable", async (request, { userId }) => {
  const rawKey = request.headers.get("idempotency-key");
  let clientId: string | undefined;
  if (rawKey !== null) {
    const key = idempotencyKeyHeader.safeParse(rawKey.trim());
    if (!key.success) {
      return apiError("VALIDATION", key.error.issues[0]!.message, {
        field: "Idempotency-Key",
      });
    }
    clientId = key.data;
  }

  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (!body.ok) return apiError(body.code, body.message);

  const parsed = variableCreateBody.safeParse(body.value);
  if (!parsed.success) return apiValidationError(parsed.error);
  const input = parsed.data;

  // The category must belong to this user and be a Variable category
  // (a Fixed category would silently vanish from variable views).
  const category = await getCategoryById(userId, input.categoryId);
  if (!category || category.type !== "Variable") {
    return apiError(
      "VALIDATION",
      "categoryId: no Variable category with this id",
      { field: "categoryId" },
    );
  }

  const { defaultCurrency } = await getSettings(userId);
  const currencyProblem = currencyMismatch(input.currency, defaultCurrency);
  if (currencyProblem) {
    return apiError("VALIDATION", `currency: ${currencyProblem}`, { field: "currency" });
  }

  const { item, replayed } = await createVariableIdempotent(userId, {
    amountPaise: input.amountPaise,
    categoryId: input.categoryId,
    date: input.date,
    currency: input.currency?.toUpperCase() ?? defaultCurrency,
    note: input.note,
    tags: input.tags,
    clientId,
  });
  if (replayed) {
    return apiOk(serializeVariable(item), {
      status: 200,
      headers: { "Idempotent-Replay": "true" },
    });
  }
  refreshDashboard();
  return apiOk(serializeVariable(item), {
    status: 201,
    headers: { Location: `${PATH}/${item.id}` },
  });
});

const notAllowed = notAllowedHandler(PATH);
export { notAllowed as PUT, notAllowed as PATCH, notAllowed as DELETE };
