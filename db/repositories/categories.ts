import "server-only";
import {
  Category,
  type CategoryDoc,
  type CategoryType,
} from "@/db/models/Category";
import { cache } from "react";
import { FixedExpense } from "@/db/models/FixedExpense";
import { VariableExpense } from "@/db/models/VariableExpense";
import { Settings } from "@/db/models/Settings";
import { connectDb } from "@/db/client";
import { lockKey, runInTransaction } from "@/db/transaction";
import { isObjectId } from "@/lib/action-result";
import type { ClientSession } from "mongoose";

export type PlainCategory = {
  id: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  createdAt: Date;
  updatedAt: Date;
};

type Lean = Omit<CategoryDoc, "_id"> & { _id: { toString(): string } };

function toPlain(c: Lean): PlainCategory {
  return {
    id: c._id.toString(),
    name: c.name,
    type: c.type,
    icon: c.icon,
    color: c.color,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

export type ListCategoriesOptions = { type?: CategoryType };

export const listCategories = cache(
  async (
    userId: string,
    opts: ListCategoriesOptions = {},
  ): Promise<PlainCategory[]> => {
    await connectDb();
    const filter: Record<string, unknown> = { userId };
    if (opts.type) filter.type = opts.type;
    const docs = await Category.find(filter)
      .sort({ type: 1, name: 1 })
      .lean<Lean[]>()
      .exec();
    return docs.map(toPlain);
  },
);

export async function getCategoryById(
  userId: string,
  id: string,
): Promise<PlainCategory | null> {
  await connectDb();
  const doc = await Category.findOne({ _id: id, userId })
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

export type NewCategoryInput = {
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
};

export async function createCategory(
  userId: string,
  input: NewCategoryInput,
): Promise<PlainCategory> {
  await connectDb();
  const created = await Category.create({ ...input, userId });
  return toPlain(created.toObject<Lean>());
}

export type CategoryPatch = {
  name?: string | undefined;
  icon?: string | undefined;
  color?: string | undefined;
  type?: CategoryType | undefined;
};

export async function updateCategory(
  userId: string,
  id: string,
  patch: CategoryPatch,
): Promise<PlainCategory | null> {
  await connectDb();
  const doc = await Category.findOneAndUpdate({ _id: id, userId }, patch, {
    returnDocument: "after",
    runValidators: true,
  })
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

export type CategoryUsage = {
  fixedExpenseCount: number;
  variableExpenseCount: number;
  /** Quick-log presets (Settings.quickPresets) pointing at the category. */
  quickPresetCount: number;
};

export function categoryUsageTotal(u: CategoryUsage): number {
  return u.fixedExpenseCount + u.variableExpenseCount + u.quickPresetCount;
}

/** Lock key for writes that must not race a category delete / re-type. */
export function categoryLockKey(id: string): string {
  return `category:${id}`;
}

/**
 * Take the category's write lock inside `session`. Expense creates /
 * re-categorizations that run in a transaction can call this so they
 * serialize against `deleteCategoryIfUnused` / `updateCategoryChecked`.
 */
export async function lockCategory(
  id: string,
  session: ClientSession,
): Promise<void> {
  await lockKey(categoryLockKey(id), session);
}

async function countUsage(
  userId: string,
  id: string,
  session?: ClientSession,
): Promise<CategoryUsage> {
  const withS = <T extends { session(s: ClientSession | null): T }>(q: T) =>
    session ? q.session(session) : q;
  const [fixedExpenseCount, variableExpenseCount, quickPresetCount] =
    await Promise.all([
      withS(FixedExpense.countDocuments({ categoryId: id, userId })).exec(),
      withS(VariableExpense.countDocuments({ categoryId: id, userId })).exec(),
      withS(
        Settings.countDocuments({ userId, "quickPresets.categoryId": id }),
      ).exec(),
    ]);
  return { fixedExpenseCount, variableExpenseCount, quickPresetCount };
}

export async function categoryUsage(
  userId: string,
  id: string,
): Promise<CategoryUsage> {
  if (!isObjectId(id)) {
    return { fixedExpenseCount: 0, variableExpenseCount: 0, quickPresetCount: 0 };
  }
  await connectDb();
  return countUsage(userId, id);
}

export type AssertCategoryResult =
  | { ok: true; category: PlainCategory }
  | { ok: false; reason: "NOT_FOUND" }
  | { ok: false; reason: "WRONG_TYPE"; actual: CategoryType };

/**
 * Check that `id` is one of the user's categories (and of `type` when
 * given). Use before writing an expense / preset that references it.
 */
export async function assertCategory(
  userId: string,
  id: unknown,
  type?: CategoryType,
): Promise<AssertCategoryResult> {
  if (!isObjectId(id)) return { ok: false, reason: "NOT_FOUND" };
  const category = await getCategoryById(userId, id);
  if (!category) return { ok: false, reason: "NOT_FOUND" };
  if (type && category.type !== type) {
    return { ok: false, reason: "WRONG_TYPE", actual: category.type };
  }
  return { ok: true, category };
}

export async function deleteCategory(
  userId: string,
  id: string,
): Promise<boolean> {
  await connectDb();
  const res = await Category.deleteOne({ _id: id, userId }).exec();
  return res.deletedCount === 1;
}

export type DeleteIfUnusedResult =
  | { ok: true }
  | { ok: false; reason: "NOT_FOUND" }
  | { ok: false; reason: "IN_USE"; usage: CategoryUsage };

/**
 * Check-and-delete in one transaction. The category's lock is taken first,
 * so any transactional writer that also calls `lockCategory` serializes
 * with us; usage counts (expenses + quick presets) are read inside the
 * transaction and the delete is conditional on them being zero.
 */
export async function deleteCategoryIfUnused(
  userId: string,
  id: string,
): Promise<DeleteIfUnusedResult> {
  if (!isObjectId(id)) return { ok: false, reason: "NOT_FOUND" };
  return runInTransaction<DeleteIfUnusedResult>(async (session) => {
    await lockCategory(id, session);
    const exists = await Category.exists({ _id: id, userId }).session(session);
    if (!exists) return { ok: false, reason: "NOT_FOUND" };
    const usage = await countUsage(userId, id, session);
    if (categoryUsageTotal(usage) > 0) {
      return { ok: false, reason: "IN_USE", usage };
    }
    const res = await Category.deleteOne({ _id: id, userId }, { session }).exec();
    return res.deletedCount === 1
      ? { ok: true }
      : { ok: false, reason: "NOT_FOUND" };
  });
}

export type UpdateCheckedResult =
  | { ok: true; category: PlainCategory }
  | { ok: false; reason: "NOT_FOUND" }
  | { ok: false; reason: "IN_USE"; usage: CategoryUsage };

/**
 * `updateCategory`, but a type change is refused while anything still
 * references the category (Fixed expenses under a Variable category would
 * skew both totals). Check + update share one transaction and lock.
 */
export async function updateCategoryChecked(
  userId: string,
  id: string,
  patch: CategoryPatch,
): Promise<UpdateCheckedResult> {
  if (!isObjectId(id)) return { ok: false, reason: "NOT_FOUND" };
  return runInTransaction<UpdateCheckedResult>(async (session) => {
    await lockCategory(id, session);
    const current = await Category.findOne({ _id: id, userId })
      .session(session)
      .lean<Lean | null>()
      .exec();
    if (!current) return { ok: false, reason: "NOT_FOUND" };
    if (patch.type !== undefined && patch.type !== current.type) {
      const usage = await countUsage(userId, id, session);
      if (categoryUsageTotal(usage) > 0) {
        return { ok: false, reason: "IN_USE", usage };
      }
    }
    const set: Record<string, unknown> = {};
    if (patch.name !== undefined) set.name = patch.name;
    if (patch.icon !== undefined) set.icon = patch.icon;
    if (patch.color !== undefined) set.color = patch.color;
    if (patch.type !== undefined) set.type = patch.type;
    const doc = await Category.findOneAndUpdate(
      { _id: id, userId },
      { $set: set },
      { returnDocument: "after", runValidators: true, session },
    )
      .lean<Lean | null>()
      .exec();
    return doc
      ? { ok: true, category: toPlain(doc) }
      : { ok: false, reason: "NOT_FOUND" };
  });
}
