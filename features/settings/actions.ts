"use server";

import { revalidatePath } from "next/cache";
import { savingsGoalsInputSchema, settingsInputSchema } from "./schema";
import {
  LEGACY_GOAL_ID,
  getSettings,
  updateSettings,
  type PlainNamedSavingsGoal,
  type PlainSettings,
} from "@/db/repositories/settings";
import { requireUser } from "@/lib/auth/server";
import {
  fromUnknown,
  fromValidation,
  ok,
  type ActionResult,
} from "@/lib/action-result";
import { checkCategory } from "@/features/shared/server/category-guard";

// Hooks/components import the result type from here.
export type { ActionResult } from "@/lib/action-result";

export async function updateSettingsAction(
  raw: unknown,
): Promise<ActionResult<PlainSettings>> {
  const user = await requireUser();
  const parsed = settingsInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const {
      savingsGoal,
      savingsGoals,
      quickPresets,
      timeZone,
      autoSettleAutoDebits,
      notifications,
      ...rest
    } = parsed.data;

    // Presets log variable expenses: each must point at one of the user's
    // own Variable categories.
    if (quickPresets) {
      const uniqueCategoryIds = [...new Set(quickPresets.map((p) => p.categoryId))];
      for (const categoryId of uniqueCategoryIds) {
        const bad = await checkCategory(
          user.id,
          categoryId,
          "Variable",
          "quickPresets",
        );
        if (bad) return bad;
      }
    }

    // Resolve which goal-shape the form sent. The new /savings/goals page
    // sends `savingsGoals` directly. Legacy SettingsForm sends the single
    // `savingsGoal` shape (or null to clear) — translate it to a one-entry
    // named goal so the new schema is the only on-disk truth. The id is
    // kept stable (existing first goal, else LEGACY_GOAL_ID) so per-goal
    // savings history doesn't orphan on every save.
    let resolvedGoals: PlainNamedSavingsGoal[] | undefined;
    if (savingsGoals !== undefined) {
      resolvedGoals = savingsGoals;
    } else if (savingsGoal !== undefined) {
      if (savingsGoal) {
        const current = await getSettings(user.id);
        resolvedGoals = [
          {
            id: current.savingsGoals[0]?.id ?? LEGACY_GOAL_ID,
            name: current.savingsGoals[0]?.name ?? "General",
            amountPaise: savingsGoal.amountPaise,
            targetDate: savingsGoal.targetDate,
            sharePct: 100,
          },
        ];
      } else {
        resolvedGoals = [];
      }
    }

    const updated = await updateSettings(user.id, {
      ...rest,
      // Only touch fields the client actually sent; omitting presets must
      // not wipe them.
      ...(quickPresets !== undefined ? { quickPresets } : {}),
      ...(timeZone !== undefined ? { timeZone } : {}),
      ...(autoSettleAutoDebits !== undefined ? { autoSettleAutoDebits } : {}),
      ...(notifications !== undefined ? { notifications } : {}),
      ...(resolvedGoals !== undefined ? { savingsGoals: resolvedGoals } : {}),
    });
    revalidatePath("/", "layout");
    return ok(updated);
  } catch (err) {
    return fromUnknown(err);
  }
}

/**
 * Focused action for the /savings/goals page — updates only the goals
 * array without round-tripping the other settings fields.
 */
export async function updateSavingsGoalsAction(
  raw: unknown,
): Promise<ActionResult<PlainSettings>> {
  const user = await requireUser();
  const parsed = savingsGoalsInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const updated = await updateSettings(user.id, {
      savingsGoals: parsed.data,
    });
    revalidatePath("/dashboard");
    revalidatePath("/savings");
    revalidatePath("/savings/goals");
    revalidatePath("/settings");
    return ok(updated);
  } catch (err) {
    return fromUnknown(err);
  }
}
