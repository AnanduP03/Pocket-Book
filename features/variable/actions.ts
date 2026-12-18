"use server";

import { z } from "zod";
import {
  MAX_BULK_IDS,
  bulkIdsSchema,
  objectIdSchema,
  variableActionInputSchema,
} from "./schema";
import { decodeVariableCursor } from "./lib/cursor";
import {
  bulkDeleteVariable,
  bulkSetCategory,
  createVariable,
  deleteVariable,
  listVariableWithCount,
  updateVariable,
  variableRangeSummary,
  type PlainVariable,
  type VariableRangeSummary,
} from "@/db/repositories/variable";
import { requireUser } from "@/lib/auth/server";
import { refreshDashboard } from "@/lib/revalidate";
import {
  fail,
  fromUnknown,
  fromValidation,
  isObjectId,
  ok,
  type ActionResult,
} from "@/lib/action-result";
import { normalizeDateInput } from "@/lib/format/date";
import { checkCategory } from "@/features/shared/server/category-guard";

// Components import the result type from here.
export type { ActionResult } from "@/lib/action-result";

export type VariableFiltersInput = {
  start?: string | null;
  end?: string | null;
  categoryIds?: string[];
  text?: string;
  page?: number;
  pageSize?: number;
  /** Keyset cursor from a previous page's `nextCursor`; wins over `page`. */
  before?: string | null;
};

export type VariablePage = {
  items: PlainVariable[];
  total: number;
  page: number;
  pageSize: number;
  /** Keyset cursor for the next page, or null when this is the last page. */
  nextCursor?: string | null;
};

const dateLike = z
  .string()
  .min(1)
  .max(40)
  .refine((v) => normalizeDateInput(v) !== null, "Invalid date");

const variableFiltersSchema = z.object({
  start: dateLike.optional().nullable(),
  end: dateLike.optional().nullable(),
  categoryIds: z.array(objectIdSchema).max(50).optional(),
  text: z.string().max(200).optional(),
  page: z.number().int().min(1).max(10_000).optional(),
  pageSize: z.number().int().min(1).max(200).optional(),
  before: z.string().max(64).optional().nullable(),
});

function rangeOf(safe: {
  start?: string | null | undefined;
  end?: string | null | undefined;
}) {
  const start = safe.start ? normalizeDateInput(safe.start) : null;
  const end = safe.end ? normalizeDateInput(safe.end) : null;
  return {
    ...(start ? { start } : {}),
    // Inclusive calendar day; the repo queries it half-open.
    ...(end ? { end } : {}),
  };
}

export async function fetchVariable(
  filters: VariableFiltersInput,
): Promise<VariablePage> {
  const user = await requireUser();
  const parsed = variableFiltersSchema.safeParse(filters);
  const safe = parsed.success ? parsed.data : {};
  const page = Math.max(1, safe.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, safe.pageSize ?? 20));
  const before = safe.before ? decodeVariableCursor(safe.before) : null;

  const { items, total, nextCursor } = await listVariableWithCount(user.id, {
    ...rangeOf(safe),
    ...(safe.categoryIds?.length ? { categoryIds: safe.categoryIds } : {}),
    ...(safe.text ? { text: safe.text } : {}),
    ...(before ? { before } : { skip: (page - 1) * pageSize }),
    limit: pageSize,
  });

  return { items, total, page, pageSize, nextCursor };
}

export async function createVariableAction(
  raw: unknown,
): Promise<ActionResult<PlainVariable>> {
  const user = await requireUser();
  const parsed = variableActionInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const bad = await checkCategory(user.id, parsed.data.categoryId, "Variable");
    if (bad) return bad;
    const created = await createVariable(user.id, {
      ...parsed.data,
      tags: parsed.data.tags ?? [],
    });
    refreshDashboard();
    return ok(created);
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function updateVariableAction(
  id: string,
  raw: unknown,
): Promise<ActionResult<PlainVariable>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Expense not found");
  const parsed = variableActionInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const bad = await checkCategory(user.id, parsed.data.categoryId, "Variable");
    if (bad) return bad;
    // clientId is create-only; never rewrite it on edit.
    const { clientId: _clientId, ...fields } = parsed.data;
    void _clientId;
    const updated = await updateVariable(user.id, id, {
      ...fields,
      tags: fields.tags ?? [],
    });
    if (!updated) return fail("NOT_FOUND", "Expense not found");
    refreshDashboard();
    return ok(updated);
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function deleteVariableAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Expense not found");
  try {
    const deleted = await deleteVariable(user.id, id);
    if (!deleted) return fail("NOT_FOUND", "Expense not found");
    refreshDashboard();
    return ok({ id });
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function bulkDeleteVariableAction(
  ids: string[],
): Promise<ActionResult<{ deleted: number }>> {
  const user = await requireUser();
  const parsed = bulkIdsSchema.safeParse(ids);
  if (!parsed.success) {
    return fail(
      "VALIDATION",
      Array.isArray(ids) && ids.length > MAX_BULK_IDS
        ? `Select at most ${MAX_BULK_IDS} items`
        : "Invalid selection",
    );
  }
  if (parsed.data.length === 0) return ok({ deleted: 0 });
  try {
    const deleted = await bulkDeleteVariable(user.id, parsed.data);
    refreshDashboard();
    return ok({ deleted });
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function bulkSetCategoryAction(
  ids: string[],
  categoryId: string,
): Promise<ActionResult<{ updated: number }>> {
  const user = await requireUser();
  const parsed = bulkIdsSchema.safeParse(ids);
  if (!parsed.success) {
    return fail(
      "VALIDATION",
      Array.isArray(ids) && ids.length > MAX_BULK_IDS
        ? `Select at most ${MAX_BULK_IDS} items`
        : "Invalid selection",
    );
  }
  if (parsed.data.length === 0) return ok({ updated: 0 });
  try {
    // Reject if the category doesn't belong to the user (cross-tenant
    // contamination on a forged categoryId) or isn't a Variable category.
    const bad = await checkCategory(user.id, categoryId, "Variable");
    if (bad) return bad;
    const updated = await bulkSetCategory(user.id, parsed.data, categoryId);
    refreshDashboard();
    return ok({ updated });
  } catch (err) {
    return fromUnknown(err);
  }
}

/**
 * Server action powering the `/variable` summary card + trend chart.
 * Filter-scoped: page/pageSize/before on the input are ignored (this data
 * doesn't change per-page). Same validation posture as `fetchVariable`
 * — invalid input is swallowed to empty filters so a stale query key
 * can't crash the render.
 */
export async function fetchVariableRangeSummary(
  filters: VariableFiltersInput,
): Promise<VariableRangeSummary> {
  const user = await requireUser();
  const parsed = variableFiltersSchema.safeParse(filters);
  const safe = parsed.success ? parsed.data : {};
  return variableRangeSummary(user.id, {
    ...rangeOf(safe),
    ...(safe.categoryIds?.length ? { categoryIds: safe.categoryIds } : {}),
    ...(safe.text ? { text: safe.text } : {}),
  });
}
