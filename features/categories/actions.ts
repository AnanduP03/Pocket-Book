"use server";

import { revalidatePath } from "next/cache";
import { categoryInputSchema } from "./schema";
import {
  createCategory,
  deleteCategoryIfUnused,
  listCategories,
  moveAndDeleteCategory,
  updateCategoryChecked,
  categoryUsageTotal,
  type CategoryUsage,
  type NewCategoryInput,
  type PlainCategory,
} from "@/db/repositories/categories";
import { requireUser } from "@/lib/auth/server";
import { loadCategoryOverview, type CategoryOverview } from "./queries";
import { refreshDashboard } from "@/lib/revalidate";
import {
  fail,
  fromUnknown as baseFromUnknown,
  fromValidation,
  isObjectId,
  ok,
  type ActionResult,
  type Fail,
} from "@/lib/action-result";

// Components import the result type from here.
export type { ActionResult } from "@/lib/action-result";

function isDuplicateName(err: unknown): boolean {
  const e = err as { code?: number; keyPattern?: Record<string, unknown> };
  return e?.code === 11000 && Boolean(e.keyPattern?.name);
}

function fromUnknown(err: unknown): Fail {
  if (isDuplicateName(err)) {
    return fail(
      "DUPLICATE_NAME",
      "A category with this name already exists for that type",
      "name",
    );
  }
  return baseFromUnknown(err);
}

/** Categories feed the app shell (quick log, presets) and the dashboard. */
function refreshCategoryViews(): void {
  revalidatePath("/", "layout");
  refreshDashboard();
}

function describeUsage({
  fixedExpenseCount,
  variableExpenseCount,
  quickPresetCount,
}: CategoryUsage): string {
  const parts: string[] = [];
  if (fixedExpenseCount > 0)
    parts.push(
      `${fixedExpenseCount} fixed expense${fixedExpenseCount === 1 ? "" : "s"}`,
    );
  if (variableExpenseCount > 0)
    parts.push(
      `${variableExpenseCount} variable expense${variableExpenseCount === 1 ? "" : "s"}`,
    );
  if (quickPresetCount > 0)
    parts.push(
      `${quickPresetCount} quick-log preset${quickPresetCount === 1 ? "" : "s"}`,
    );
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/**
 * Starter set offered on first run (mirrors db/seed.ts). Colors must stay
 * inside the pastel palette the Category model validates against.
 */
const STARTER_CATEGORIES: NewCategoryInput[] = [
  { name: "Rent", type: "Fixed", icon: "Home", color: "#D8C7E8" },
  { name: "EMI", type: "Fixed", icon: "CreditCard", color: "#FFD3B8" },
  { name: "Insurance", type: "Fixed", icon: "ShieldCheck", color: "#C5DCEE" },
  { name: "Subscriptions", type: "Fixed", icon: "Sparkles", color: "#F9C8D9" },
  { name: "Investments", type: "Fixed", icon: "PiggyBank", color: "#C8E6D0" },
  { name: "Recharge", type: "Fixed", icon: "Smartphone", color: "#E8D5C4" },
  { name: "Utilities", type: "Variable", icon: "Zap", color: "#FCE8B2" },
  { name: "Food", type: "Variable", icon: "Utensils", color: "#FFD3B8" },
  { name: "Travel", type: "Variable", icon: "Car", color: "#C5DCEE" },
  { name: "Health", type: "Variable", icon: "HeartPulse", color: "#F9C8D9" },
  { name: "Other", type: "Variable", icon: "Sparkle", color: "#D4E4D8" },
];

/**
 * Insert the starter categories for `userId` if they have none yet.
 * Idempotent: a user with any category is left alone, and the unique
 * (userId, name, type) index turns a concurrent double-seed into
 * per-row duplicate errors that are ignored. Returns how many were added.
 */
async function seedStarterCategories(userId: string): Promise<number> {
  const existing = await listCategories(userId);
  if (existing.length > 0) return 0;
  const results = await Promise.allSettled(
    STARTER_CATEGORIES.map((c) => createCategory(userId, c)),
  );
  let added = 0;
  for (const r of results) {
    if (r.status === "fulfilled") added++;
    else if ((r.reason as { code?: number })?.code !== 11000) throw r.reason;
  }
  return added;
}

/** One-tap "Add starter categories" (quick-log empty state, first run). */
export async function seedStarterCategoriesAction(): Promise<
  ActionResult<{ added: number }>
> {
  const user = await requireUser();
  try {
    const added = await seedStarterCategories(user.id);
    if (added > 0) refreshCategoryViews();
    return ok({ added });
  } catch (err) {
    return fromUnknown(err);
  }
}

/**
 * Server-render variant for the first dashboard visit: seeds without
 * revalidating (the page that calls it renders the fresh list itself).
 * Never throws; a failure just leaves the user on the empty state.
 */
export async function ensureStarterCategories(): Promise<number> {
  const user = await requireUser();
  try {
    return await seedStarterCategories(user.id);
  } catch (err) {
    console.error("[categories] starter seed failed", err);
    return 0;
  }
}

export async function fetchCategories(): Promise<PlainCategory[]> {
  const user = await requireUser();
  return listCategories(user.id);
}

export async function createCategoryAction(
  raw: unknown,
): Promise<ActionResult<PlainCategory>> {
  const user = await requireUser();
  const parsed = categoryInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const created = await createCategory(user.id, parsed.data);
    refreshCategoryViews();
    return ok(created);
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function updateCategoryAction(
  id: string,
  raw: unknown,
): Promise<ActionResult<PlainCategory>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Category not found");
  const parsed = categoryInputSchema.partial().safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const result = await updateCategoryChecked(user.id, id, parsed.data);
    if (!result.ok) {
      if (result.reason === "NOT_FOUND") {
        return fail("NOT_FOUND", "Category not found");
      }
      // Re-typing a category in use would leave Fixed expenses under a
      // Variable category (or vice versa) and skew both totals.
      return fail(
        "CATEGORY_IN_USE",
        `Can't change the type: linked to ${describeUsage(result.usage)}.`,
        "type",
      );
    }
    const updated = result.category;
    refreshCategoryViews();
    return ok(updated);
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function deleteCategoryAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Category not found");
  try {
    const result = await deleteCategoryIfUnused(user.id, id);
    if (result.ok) {
      refreshCategoryViews();
      return ok({ id });
    }
    if (result.reason === "NOT_FOUND") {
      return fail("NOT_FOUND", "Category not found");
    }
    return fail(
      "CATEGORY_IN_USE",
      `Linked to ${describeUsage(result.usage)}. Reassign or delete those first.`,
    );
  } catch (err) {
    return fromUnknown(err);
  }
}

/** The Categories page's data, refetched after every change. */
export async function fetchCategoryOverview(): Promise<CategoryOverview> {
  const user = await requireUser();
  return loadCategoryOverview(user.id);
}

/**
 * Re-file everything in one category under another of the same type, then
 * delete it. The user picks the target and confirms in the delete dialog.
 */
export async function moveAndDeleteCategoryAction(
  id: string,
  targetId: string,
): Promise<ActionResult<{ id: string; moved: number }>> {
  const user = await requireUser();
  try {
    const result = await moveAndDeleteCategory(user.id, id, targetId);
    if (!result.ok) {
      switch (result.reason) {
        case "NOT_FOUND":
          return fail("NOT_FOUND", "Category not found");
        case "TARGET_NOT_FOUND":
          return fail("NOT_FOUND", "The category to move into no longer exists", "targetId");
        case "SAME_CATEGORY":
          return fail("VALIDATION", "Pick a different category to move into", "targetId");
        case "WRONG_TYPE":
          return fail("VALIDATION", "Move into a category of the same type", "targetId");
      }
    }
    refreshCategoryViews();
    return ok({ id, moved: categoryUsageTotal(result.moved) });
  } catch (err) {
    return fromUnknown(err);
  }
}
