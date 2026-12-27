"use server";

import { todayInTimeZone } from "@/lib/format/date";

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
  bulkSetGroup,
  createVariable,
  deleteVariable,
  getVariableById,
  isLinkedVariable,
  listVariableWithCount,
  countLikelyDuplicates,
  VARIABLE_SORTS,
  type VariableSort,
  updateVariable,
  variableRangeSummary,
  type PlainVariable,
  type VariableRangeSummary,
} from "@/db/repositories/variable";
import { isActiveCard, isOwnCard } from "@/db/repositories/cards";
import { isOwnGroup, ownGroupOrNull } from "@/db/repositories/groups";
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
import { currencyMismatch } from "@/features/shared/currency";
import { getSettings } from "@/db/repositories/settings";

// Components import the result type from here.
export type { ActionResult } from "@/lib/action-result";

export type VariableFiltersInput = {
  start?: string | null;
  end?: string | null;
  categoryIds?: string[];
  groupId?: string;
  text?: string;
  page?: number;
  pageSize?: number;
  /** Keyset cursor from a previous page's `nextCursor`; wins over `page`. */
  before?: string | null;
  sort?: VariableSort;
  minAmountPaise?: number | null;
  maxAmountPaise?: number | null;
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
  groupId: z.union([objectIdSchema, z.literal("none")]).optional(),
  text: z.string().max(200).optional(),
  page: z.number().int().min(1).max(10_000).optional(),
  pageSize: z.number().int().min(1).max(200).optional(),
  before: z.string().max(64).optional().nullable(),
  sort: z.enum(VARIABLE_SORTS).optional(),
  minAmountPaise: z.number().int().min(0).max(1e13).optional().nullable(),
  maxAmountPaise: z.number().int().min(0).max(1e13).optional().nullable(),
});

/** Spread only the optional list filters that are set. */
function listExtras(safe: z.infer<typeof variableFiltersSchema>) {
  return {
    ...(safe.groupId ? { groupId: safe.groupId } : {}),
    ...(safe.sort ? { sort: safe.sort } : {}),
    ...(safe.minAmountPaise != null ? { minAmountPaise: safe.minAmountPaise } : {}),
    ...(safe.maxAmountPaise != null ? { maxAmountPaise: safe.maxAmountPaise } : {}),
  };
}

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
    ...listExtras(safe),
    ...(before ? { before } : { skip: (page - 1) * pageSize }),
    limit: pageSize,
  });

  return { items, total, page, pageSize, nextCursor };
}

/** A created expense, plus how many others share its day, amount and
 *  category (a likely double entry: the client offers Undo). */
export type CreatedVariable = PlainVariable & { likelyDuplicates: number };

export async function createVariableAction(
  raw: unknown,
): Promise<ActionResult<CreatedVariable>> {
  const user = await requireUser();
  const parsed = variableActionInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const bad =
      (await checkCategory(user.id, parsed.data.categoryId, "Variable")) ??
      (await checkEntryCurrency(user.id, parsed.data.currency));
    if (bad) return bad;
    // Any of the user's cards: Undo restores an expense on a card removed since.
    if (parsed.data.cardId && !(await isOwnCard(user.id, parsed.data.cardId))) {
      return fail("NOT_FOUND", "Card not found", "cardId");
    }
    const created = await createVariable(user.id, {
      ...parsed.data,
      tags: parsed.data.tags ?? [],
      cardId: parsed.data.cardId ?? null,
      groupId: await ownGroupOrNull(user.id, parsed.data.groupId),
    });
    refreshDashboard();
    // Advisory only: a failure here must not turn a saved expense into an
    // error the user retries (which would create the duplicate).
    const likelyDuplicates = await countLikelyDuplicates(user.id, created).catch(
      () => 0,
    );
    return ok({ ...created, likelyDuplicates });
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
    const bad =
      (await checkCategory(user.id, parsed.data.categoryId, "Variable")) ??
      (await checkEntryCurrency(user.id, parsed.data.currency));
    if (bad) return bad;
    if (parsed.data.cardId && !(await isActiveCard(user.id, parsed.data.cardId))) {
      // A card removed since keeps its old expenses; it just can't be picked anew.
      const existing = await getVariableById(user.id, id);
      if (existing?.cardId !== parsed.data.cardId) {
        return fail("NOT_FOUND", "That card isn't in use any more", "cardId");
      }
    }
    // clientId is create-only; never rewrite it on edit.
    const { clientId: _clientId, ...fields } = parsed.data;
    void _clientId;
    const updated = await updateVariable(user.id, id, {
      ...fields,
      tags: fields.tags ?? [],
      cardId: fields.cardId ?? null,
      // Absent (a page loaded before groups existed) leaves it alone.
      groupId:
        fields.groupId === undefined ? undefined : await ownGroupOrNull(user.id, fields.groupId),
    });
    if (!updated) return missingOrLinked(user.id, id);
    refreshDashboard();
    return ok(updated);
  } catch (err) {
    return fromUnknown(err);
  }
}

async function missingOrLinked(userId: string, id: string) {
  return (await isLinkedVariable(userId, id))
    ? fail("LINKED", "This is money you lent. Change or remove it in Owed to you.")
    : fail("NOT_FOUND", "Expense not found");
}

export async function deleteVariableAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Expense not found");
  try {
    const deleted = await deleteVariable(user.id, id);
    if (!deleted) return missingOrLinked(user.id, id);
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

/** Put expenses in a group, or take them out of theirs (null). */
export async function bulkSetGroupAction(
  ids: string[],
  groupId: string | null,
  /** Only change expenses in this group now (null = in none). */
  from?: string | null,
): Promise<ActionResult<{ updated: number; ids: string[] }>> {
  const user = await requireUser();
  const parsed = bulkIdsSchema.safeParse(ids);
  if (!parsed.success) return fail("VALIDATION", `Select at most ${MAX_BULK_IDS} items`);
  if (from !== undefined && from !== null && !isObjectId(from)) return fail("NOT_FOUND", "Group not found");
  if (parsed.data.length === 0) return ok({ updated: 0, ids: [] });
  try {
    if (groupId !== null && !(await isOwnGroup(user.id, groupId))) {
      return fail("NOT_FOUND", "That group doesn't exist any more");
    }
    const changed = await bulkSetGroup(user.id, parsed.data, groupId, from);
    refreshDashboard();
    return ok({ updated: changed.length, ids: changed });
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
  const { timeZone } = await getSettings(user.id);
  return variableRangeSummary(
    user.id,
    {
      ...rangeOf(safe),
      ...(safe.categoryIds?.length ? { categoryIds: safe.categoryIds } : {}),
      ...(safe.text ? { text: safe.text } : {}),
      ...listExtras(safe),
    },
    todayInTimeZone(timeZone),
  );
}

/** Refuse a currency other than the user's own (see features/shared/currency). */
async function checkEntryCurrency(userId: string, currency: string | undefined) {
  const { defaultCurrency } = await getSettings(userId);
  const problem = currencyMismatch(currency, defaultCurrency);
  return problem ? fail("VALIDATION", problem, "currency") : null;
}
