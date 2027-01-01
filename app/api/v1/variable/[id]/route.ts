import {
  deleteVariable,
  getVariableById,
  updateVariable,
  type VariablePatch,
} from "@/db/repositories/variable";
import { getCategoryById } from "@/db/repositories/categories";
import { isObjectId } from "@/lib/action-result";
import { notAllowedHandler, withApi } from "@/lib/api/handler";
import { readJsonBody } from "@/lib/api/body";
import {
  apiError,
  apiNoContent,
  apiOk,
  apiValidationError,
} from "@/lib/api/response";
import { MAX_BODY_BYTES, variablePatchBody } from "@/lib/api/schemas";
import { serializeVariable } from "@/lib/api/serialize";
import { refreshDashboard } from "@/lib/revalidate";

/**
 *   GET    /api/v1/variable/{id}  → variable:read
 *   PATCH  /api/v1/variable/{id}  → variable:change
 *   DELETE /api/v1/variable/{id}  → variable:change (204)
 *
 * Malformed, missing and other users' ids all answer the same 404, so ids
 * can't be probed for existence.
 */

type Params = { id: string };

const notFound = () => apiError("NOT_FOUND", "Variable expense not found");

export const GET = withApi<Params>("variable", async (_req, { userId, params }) => {
  if (!isObjectId(params.id)) return notFound();
  const item = await getVariableById(userId, params.id);
  return item ? apiOk(serializeVariable(item)) : notFound();
});

export const PATCH = withApi<Params>(
  "variable",
  async (request, { userId, params }) => {
    if (!isObjectId(params.id)) return notFound();

    const body = await readJsonBody(request, MAX_BODY_BYTES);
    if (!body.ok) return apiError(body.code, body.message);
    const parsed = variablePatchBody.safeParse(body.value);
    if (!parsed.success) return apiValidationError(parsed.error);
    const input = parsed.data;

    if (input.categoryId !== undefined) {
      const category = await getCategoryById(userId, input.categoryId);
      if (!category || category.type !== "Variable") {
        return apiError(
          "VALIDATION",
          "categoryId: no Variable category with this id",
          { field: "categoryId" },
        );
      }
    }

    const patch: VariablePatch = {};
    if (input.amountPaise !== undefined) patch.amountPaise = input.amountPaise;
    if (input.categoryId !== undefined) patch.categoryId = input.categoryId;
    if (input.date !== undefined) patch.date = input.date;
    if (input.note !== undefined) patch.note = input.note;
    if (input.tags !== undefined) patch.tags = input.tags;

    const updated = await updateVariable(userId, params.id, patch);
    if (!updated) return notFound();
    refreshDashboard();
    return apiOk(serializeVariable(updated));
  },
);

export const DELETE = withApi<Params>(
  "variable",
  async (_req, { userId, params }) => {
    if (!isObjectId(params.id)) return notFound();
    const deleted = await deleteVariable(userId, params.id);
    if (!deleted) return notFound();
    refreshDashboard();
    return apiNoContent();
  },
);

const notAllowed = notAllowedHandler("/api/v1/variable/{id}");
export { notAllowed as POST, notAllowed as PUT };
