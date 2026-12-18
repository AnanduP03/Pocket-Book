"use server";

import { incomeActionInputSchema } from "./schema";
import {
  createIncome,
  deleteIncome,
  listIncomeEntries,
  updateIncome,
  type PlainIncomeEntry,
} from "@/db/repositories/income";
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

// Components import the result type from here.
export type { ActionResult } from "@/lib/action-result";

export async function fetchIncome(): Promise<PlainIncomeEntry[]> {
  const user = await requireUser();
  return listIncomeEntries(user.id);
}

export async function createIncomeAction(
  raw: unknown,
): Promise<ActionResult<PlainIncomeEntry>> {
  const user = await requireUser();
  const parsed = incomeActionInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const created = await createIncome(user.id, parsed.data);
    refreshDashboard();
    return ok(created);
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function updateIncomeAction(
  id: string,
  raw: unknown,
): Promise<ActionResult<PlainIncomeEntry>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Entry not found");
  const parsed = incomeActionInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const updated = await updateIncome(user.id, id, parsed.data);
    if (!updated) return fail("NOT_FOUND", "Entry not found");
    refreshDashboard();
    return ok(updated);
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function deleteIncomeAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Entry not found");
  try {
    const deleted = await deleteIncome(user.id, id);
    if (!deleted) return fail("NOT_FOUND", "Entry not found");
    refreshDashboard();
    return ok({ id });
  } catch (err) {
    return fromUnknown(err);
  }
}
