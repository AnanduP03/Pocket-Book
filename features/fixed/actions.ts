"use server";

import { fixedInputSchema } from "./schema";
import {
  addHeldCycle,
  addSkippedCycle,
  createFixed,
  deleteFixed,
  getFixedById,
  listFixed,
  removeSkippedCycle,
  updateFixed,
  type FixedPatch,
  type PlainFixedExpense,
} from "@/db/repositories/fixed";
import {
  bulkRecordPayments,
  listPaymentsFor,
  listPaymentsAttributedToRange,
  recordPayment,
  removePaymentAndResync,
  unmarkLatestPayment,
  type PlainPayment,
} from "@/db/repositories/payments";
import { getSettings } from "@/db/repositories/settings";
import { checkCategory } from "@/features/shared/server/category-guard";
import { cycleBoundsAt, deriveStatus, ruleOf } from "./lib/billing";
import { reconcileScheduleChange, ruleChanged } from "./lib/schedule-change";
import {
  fail,
  fromUnknown,
  fromValidation,
  isObjectId,
  ok,
  type ActionResult,
} from "@/lib/action-result";
import {
  startOfMonthUtc,
  startOfNextMonthUtc,
  todayInTimeZone,
} from "@/lib/format/date";
import { isActiveCard } from "@/db/repositories/cards";
import { requireUser } from "@/lib/auth/server";
import { refreshDashboard } from "@/lib/revalidate";

export type { ActionResult } from "@/lib/action-result";

const notFound = () => fail("NOT_FOUND", "Fixed expense not found");

/** The user's "today" (UTC-midnight encoded) in their time zone. */
async function userToday(userId: string): Promise<Date> {
  const settings = await getSettings(userId);
  return todayInTimeZone(settings.timeZone);
}

export async function fetchFixed(): Promise<PlainFixedExpense[]> {
  const user = await requireUser();
  return listFixed(user.id);
}

/**
 * Payments recorded in the current calendar month for the given fixed
 * expenses. Powers the "This month" hero card's paid/remaining numbers.
 */
export async function fetchFixedMonthPayments(
  fixedIds: string[],
): Promise<PlainPayment[]> {
  const user = await requireUser();
  const ids = Array.isArray(fixedIds) ? fixedIds.filter(isObjectId) : [];
  if (ids.length === 0) return [];
  const today = await userToday(user.id);
  // By cycle, not paid date (see app/(app)/fixed/page.tsx).
  const wanted = new Set(ids);
  const rows = await listPaymentsAttributedToRange(
    user.id,
    startOfMonthUtc(today),
    startOfNextMonthUtc(today),
  );
  return rows.filter((p) => wanted.has(p.fixedExpenseId));
}

export async function createFixedAction(
  raw: unknown,
): Promise<ActionResult<PlainFixedExpense>> {
  const user = await requireUser();
  const parsed = fixedInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const catFail = await checkCategory(user.id, parsed.data.categoryId, "Fixed");
    if (catFail) return catFail;
    if (parsed.data.cardId && !(await isActiveCard(user.id, parsed.data.cardId))) {
      return fail("NOT_FOUND", "That card isn't in use any more", "cardId");
    }
    const created = await createFixed(user.id, {
      ...parsed.data,
      cardId: parsed.data.cardId ?? null,
      lastPaidDate: null,
    });
    refreshDashboard();
    return { ok: true, data: created };
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function updateFixedAction(
  id: string,
  raw: unknown,
): Promise<ActionResult<PlainFixedExpense>> {
  const user = await requireUser();
  if (!isObjectId(id)) return notFound();
  const parsed = fixedInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const catFail = await checkCategory(user.id, parsed.data.categoryId, "Fixed");
    if (catFail) return catFail;
    const existing = await getFixedById(user.id, id);
    if (!existing) return notFound();
    if (
      parsed.data.cardId &&
      parsed.data.cardId !== existing.cardId &&
      !(await isActiveCard(user.id, parsed.data.cardId))
    ) {
      return fail("NOT_FOUND", "That card isn't in use any more", "cardId");
    }
    const patch: FixedPatch = { ...parsed.data, cardId: parsed.data.cardId ?? null };
    const oldRule = ruleOf(existing);
    const newRule = ruleOf({ ...existing, ...patch });
    if (ruleChanged(oldRule, newRule)) {
      // Skipped cycles / lastPaidDate are keyed to the old schedule.
      const reconciled = reconcileScheduleChange({
        oldRule,
        newRule,
        skippedCycles: existing.skippedCycles,
        lastPaidDate: existing.lastPaidDate,
        today: await userToday(user.id),
      });
      patch.skippedCycles = reconciled.skippedCycles;
      patch.lastPaidDate = reconciled.lastPaidDate;
    }
    const updated = await updateFixed(user.id, id, patch);
    if (!updated) return notFound();
    refreshDashboard();
    return ok(updated);
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function deleteFixedAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return notFound();
  try {
    const ok = await deleteFixed(user.id, id);
    if (!ok) {
      return notFound();
    }
    refreshDashboard();
    return { ok: true, data: { id } };
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function setActiveAction(
  id: string,
  isActive: boolean,
): Promise<ActionResult<PlainFixedExpense>> {
  const user = await requireUser();
  if (!isObjectId(id)) return notFound();
  if (typeof isActive !== "boolean") return fail("VALIDATION", "Invalid value");
  try {
    const updated = await updateFixed(user.id, id, { isActive });
    if (!updated) {
      return notFound();
    }
    refreshDashboard();
    return { ok: true, data: updated };
  } catch (err) {
    return fromUnknown(err);
  }
}

/**
 * Mark the current cycle paid. Idempotent per cycle: the payment stores
 * its `cycleStart` (unique per expense), and insert + lastPaidDate update
 * share one transaction. A replay returns the existing payment.
 */
export async function markPaidAction(
  id: string,
): Promise<ActionResult<{ fixed: PlainFixedExpense; payment: PlainPayment }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return notFound();
  try {
    const f = await getFixedById(user.id, id);
    if (!f) return notFound();
    const today = await userToday(user.id);
    const bounds = cycleBoundsAt(ruleOf(f), today);
    const res = await recordPayment(user.id, {
      fixedExpenseId: id,
      paidDate: today,
      cycleStart: bounds?.start ?? null,
      amountPaise: f.amountPaise,
      note: null,
    });
    if (!res) return notFound();
    const updated = await getFixedById(user.id, id);
    if (!updated) return notFound();
    refreshDashboard();
    return ok({ fixed: updated, payment: res.payment });
  } catch (err) {
    return fromUnknown(err);
  }
}

/**
 * After a payment is removed from an auto-debit bill, hold the now-unpaid
 * cycle so auto-settle doesn't immediately record it again: the user is
 * telling us the debit didn't go through.
 */
async function holdAutoDebitCycle(userId: string, id: string): Promise<void> {
  const f = await getFixedById(userId, id);
  if (!f || !f.isAutoDebit) return;
  const today = await userToday(userId);
  const rule = ruleOf(f);
  const status = deriveStatus(
    rule,
    f.lastPaidDate ? new Date(f.lastPaidDate) : null,
    today,
    f.isActive,
    f.skippedCycles ?? null,
  );
  if (status !== "overdue") return;
  const bounds = cycleBoundsAt(rule, today);
  if (bounds) await addHeldCycle(userId, id, bounds.start);
}

export async function unmarkPaidAction(
  id: string,
): Promise<ActionResult<{ fixed: PlainFixedExpense }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return notFound();
  try {
    const { deleted } = await unmarkLatestPayment(user.id, id);
    if (!deleted) {
      return {
        ok: false,
        error: { code: "NO_PAYMENTS", message: "No payments to undo" },
      };
    }
    await holdAutoDebitCycle(user.id, id);
    const updated = await getFixedById(user.id, id);
    if (!updated) {
      return notFound();
    }
    refreshDashboard();
    return { ok: true, data: { fixed: updated } };
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function confirmAutoDebitAction(
  ids: string[],
): Promise<ActionResult<{ confirmed: number }>> {
  const user = await requireUser();
  try {
    const valid = Array.isArray(ids) ? ids.filter(isObjectId) : [];
    if (valid.length === 0) return ok({ confirmed: 0 });
    // Fetch all candidates in one query and filter in memory. The status
    // check plus the per-cycle unique index make a replayed confirm a
    // no-op (e.g. retry after a flaky network).
    const today = await userToday(user.id);
    const idSet = new Set(valid);
    const all = await listFixed(user.id, { activeOnly: true });
    const items = all
      .filter((f) => idSet.has(f.id))
      .filter((f) => {
        const status = deriveStatus(
          ruleOf(f),
          f.lastPaidDate ? new Date(f.lastPaidDate) : null,
          today,
          f.isActive,
          f.skippedCycles ?? null,
        );
        return status === "overdue";
      });
    if (items.length === 0) return { ok: true, data: { confirmed: 0 } };
    const { inserted } = await bulkRecordPayments(
      user.id,
      items.map((f) => ({
        fixedExpenseId: f.id,
        cycleStart: cycleBoundsAt(ruleOf(f), today)?.start ?? null,
        amountPaise: f.amountPaise,
        note: "Auto-debit confirmed",
      })),
      today,
    );
    refreshDashboard();
    return { ok: true, data: { confirmed: inserted } };
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function listPaymentsAction(
  fixedExpenseId: string,
): Promise<PlainPayment[]> {
  const user = await requireUser();
  if (!isObjectId(fixedExpenseId)) return [];
  return listPaymentsFor(user.id, fixedExpenseId);
}

export async function deletePaymentAction(
  paymentId: string,
  fixedExpenseId: string,
): Promise<ActionResult<{ id: string; lastPaidDate: Date | null }>> {
  const user = await requireUser();
  if (!isObjectId(paymentId) || !isObjectId(fixedExpenseId)) {
    return fail("NOT_FOUND", "Payment not found");
  }
  try {
    const { deleted, nextPaidDate } = await removePaymentAndResync(
      user.id,
      paymentId,
      fixedExpenseId,
    );
    if (!deleted) {
      return {
        ok: false,
        error: { code: "NOT_FOUND", message: "Payment not found" },
      };
    }
    await holdAutoDebitCycle(user.id, fixedExpenseId);
    refreshDashboard();
    return {
      ok: true,
      data: { id: paymentId, lastPaidDate: nextPaidDate },
    };
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function fetchAutoDebitNeedsConfirm(): Promise<
  PlainFixedExpense[]
> {
  const user = await requireUser();
  const all = await listFixed(user.id, { activeOnly: true });
  const now = await userToday(user.id);
  return all.filter((f) => {
    if (!f.isAutoDebit) return false;
    const status = deriveStatus(
      ruleOf(f),
      f.lastPaidDate ? new Date(f.lastPaidDate) : null,
      now,
      f.isActive,
      f.skippedCycles ?? null,
    );
    return status === "overdue";
  });
}

export async function skipCycleAction(
  id: string,
): Promise<ActionResult<{ fixed: PlainFixedExpense; cycleStart: Date }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return notFound();
  try {
    const f = await getFixedById(user.id, id);
    if (!f) return notFound();
    const today = await userToday(user.id);
    const bounds = cycleBoundsAt(ruleOf(f), today);
    if (!bounds) {
      return {
        ok: false,
        error: {
          code: "NO_CYCLE",
          message: "No active cycle to skip right now",
        },
      };
    }
    const updated = await addSkippedCycle(user.id, id, bounds.start);
    if (!updated) {
      return notFound();
    }
    refreshDashboard();
    return { ok: true, data: { fixed: updated, cycleStart: bounds.start } };
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function unskipCycleAction(
  id: string,
): Promise<ActionResult<{ fixed: PlainFixedExpense; cycleStart: Date }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return notFound();
  try {
    const f = await getFixedById(user.id, id);
    if (!f) return notFound();
    const today = await userToday(user.id);
    const bounds = cycleBoundsAt(ruleOf(f), today);
    if (!bounds) {
      return {
        ok: false,
        error: {
          code: "NO_CYCLE",
          message: "No active cycle to un-skip",
        },
      };
    }
    const updated = await removeSkippedCycle(user.id, id, bounds.start);
    if (!updated) {
      return notFound();
    }
    refreshDashboard();
    return { ok: true, data: { fixed: updated, cycleStart: bounds.start } };
  } catch (err) {
    return fromUnknown(err);
  }
}
