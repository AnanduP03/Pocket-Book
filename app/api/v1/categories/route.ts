import { listCategories } from "@/db/repositories/categories";
import { notAllowedHandler, withApi } from "@/lib/api/handler";
import { apiOk, apiValidationError } from "@/lib/api/response";
import { categoriesListQuery, searchParamsToObject } from "@/lib/api/schemas";
import { serializeCategory } from "@/lib/api/serialize";

/**
 * External REST endpoint for categories, authenticated by a Personal Access
 * Token. Read-only — categories are created inside the app. Handy for looking
 * up a `categoryId` before logging a variable expense.
 *
 *   GET /api/v1/categories[?type=Fixed|Variable] → scope categories:read
 */

export const GET = withApi("categories", async (request, { userId }) => {
  const parsed = categoriesListQuery.safeParse(
    searchParamsToObject(new URL(request.url).searchParams),
  );
  if (!parsed.success) return apiValidationError(parsed.error);
  const { type } = parsed.data;
  const items = await listCategories(userId, type ? { type } : {});
  return apiOk(items.map(serializeCategory));
});

const notAllowed = notAllowedHandler("/api/v1/categories");
export {
  notAllowed as POST,
  notAllowed as PUT,
  notAllowed as PATCH,
  notAllowed as DELETE,
};
