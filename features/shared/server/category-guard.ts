import "server-only";
import type { CategoryType } from "@/db/models/Category";
import { getCategoryById } from "@/db/repositories/categories";
import { fail, isObjectId, type Fail } from "@/lib/action-result";

/**
 * Verify `categoryId` belongs to `userId` (and, when given, is of `type`).
 * Returns a ready-to-return `Fail` on mismatch, or null when the category is
 * usable. Prevents cross-tenant references from forged ids and e.g. logging
 * a variable expense against a Fixed category.
 */
export async function checkCategory(
  userId: string,
  categoryId: unknown,
  type?: CategoryType,
  field: string = "categoryId",
): Promise<Fail | null> {
  if (!isObjectId(categoryId)) {
    return fail("VALIDATION", "Pick a category", field);
  }
  const cat = await getCategoryById(userId, categoryId);
  if (!cat) return fail("NOT_FOUND", "Category not found", field);
  if (type && cat.type !== type) {
    return fail("VALIDATION", `Pick a ${type} category`, field);
  }
  return null;
}
