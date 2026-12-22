"use server";

import { revalidatePath } from "next/cache";
import { setBudgetFrom, type PlainBudget } from "@/db/repositories/budgets";
import { assertCategory } from "@/db/repositories/categories";
import { getSettings } from "@/db/repositories/settings";
import { requireUser } from "@/lib/auth/server";
import { todayInTimeZone } from "@/lib/format/date";
import { refreshDashboard } from "@/lib/revalidate";
import {
  fail,
  fromUnknown,
  fromValidation,
  ok,
  type ActionResult,
} from "@/lib/action-result";
import { budgetInputSchema } from "./schema";

/**
 * Set (or with 0, remove) a category's budget from the start of the
 * user's current month. Earlier months keep the budget they had.
 */
export async function setBudgetAction(
  raw: unknown,
): Promise<ActionResult<PlainBudget>> {
  const user = await requireUser();
  const parsed = budgetInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  const { categoryId, ...value } = parsed.data;
  try {
    const cat = await assertCategory(user.id, categoryId, "Variable");
    if (!cat.ok) {
      return fail(
        "NOT_FOUND",
        cat.reason === "WRONG_TYPE"
          ? "Budgets are for spending categories"
          : "Category not found",
        "categoryId",
      );
    }
    const settings = await getSettings(user.id);
    const today = todayInTimeZone(settings.timeZone);
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const saved = await setBudgetFrom(user.id, categoryId, monthStart, {
      ...value,
      // Rollover is a monthly idea; a yearly budget never carries.
      rollover: value.period === "month" && value.rollover,
    });
    refreshDashboard();
    revalidatePath("/money/budgets");
    return ok(saved);
  } catch (err) {
    return fromUnknown(err);
  }
}
