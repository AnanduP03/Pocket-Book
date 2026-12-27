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
import type { MissedPayment } from "./lib/missed-cycles";
import { loadMissedPayments } from "./server/missed";
import { dueDatesChanged, reconcileScheduleChange, ruleChanged } from "./lib/schedule-change";
import {
  fail,
  fromUnknown,
  fromValidation,
  isObjectId,
  ok,
  type ActionResult,
} from "@/lib/action-result";
import {
  normalizeDateInput,
  startOfMonthUtc,
  startOfNextMonthUtc,
  todayInTimeZone,
} from "@/lib/format/date";
import { isActiveCard } from "@/db/repositories/cards";
import { ownGroupOrNull } from "@/db/repositories/groups";
import { requireUser } from "@/lib/auth/server";
import { refreshDashboard } from "@/lib/revalidate";

export type { ActionResult } from "@/lib/action-result";

const alreadyPaid = () =>
  fail("ALREADY_PAID", "That payment is already recorded. Nothing was changed.");
const notMissed = () =>
  fail("STALE", "That payment isn't waiting any more. Refresh the page.");

/** A positive whole number of paise. */
const isAmount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;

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
      groupId: await ownGroupOrNull(user.id, parsed.data.groupId),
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
    const patch: FixedPatch = {
      ...parsed.data,
      cardId: parsed.data.cardId ?? null,
      // Absent (a page loaded before groups existed) leaves it alone.
      groupId:
        parsed.data.groupId === undefined
          ? (existing.groupId ?? null)
          : await ownGroupOrNull(user.id, parsed.data.groupId),
    };
    const oldRule = ruleOf(existing);
    const newRule = ruleOf({ ...existing, ...patch });
    if (ruleChanged(oldRule, newRule)) {
      // Skipped cycles / lastPaidDate are keyed to the old schedule.
      const today = await userToday(user.id);
      const reconciled = reconcileScheduleChange({
        oldRule,
        newRule,
        skippedCycles: existing.skippedCycles,
        lastPaidDate: existing.lastPaidDate,
        today,
      });
      patch.skippedCycles = reconciled.skippedCycles;
      patch.lastPaidDate = reconciled.lastPaidDate;
      if (reconciled.holdCycle) {
        patch.heldCycles = [...(existing.heldCycles ?? []), reconciled.holdCycle];
      }
      // Older cycles belonged to another schedule: don't call them missed.
      if (dueDatesChanged(oldRule, newRule)) patch.missedFrom = today;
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
    const existing = await getFixedById(user.id, id);
    if (!existing) return notFound();
    // The months it was paused were not missed.
    const resumed = isActive && !existing.isActive;
    const updated = await updateFixed(user.id, id, {
      isActive,
      ...(resumed ? { missedFrom: await userToday(user.id) } : {}),
    });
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
 * share one transaction. A replay returns the existing payment. Pass
 * `amountPaise` when this cycle cost something other than the usual amount;
 * then an already-paid cycle is an error, since that amount wasn't saved.
 */
export async function markPaidAction(
  id: string,
  amountPaise?: number,
): Promise<ActionResult<{ fixed: PlainFixedExpense; payment: PlainPayment }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return notFound();
  if (amountPaise !== undefined && !isAmount(amountPaise)) {
    return fail("VALIDATION", "Enter an amount above zero", "amountPaise");
  }
  try {
    const f = await getFixedById(user.id, id);
    if (!f) return notFound();
    const today = await userToday(user.id);
    const bounds = cycleBoundsAt(ruleOf(f), today);
    if (!bounds) {
      return fail("NO_CYCLE", "This bill has nothing due right now. Refresh the page.");
    }
    const res = await recordPayment(user.id, {
      fixedExpenseId: id,
      paidDate: today,
      cycleStart: bounds.start,
      amountPaise: amountPaise ?? f.amountPaise,
      note: null,
    });
    if (!res) return notFound();
    if (!res.created && amountPaise !== undefined) return alreadyPaid();
    const updated = await getFixedById(user.id, id);
    if (!updated) return notFound();
    refreshDashboard();
    return ok({ fixed: updated, payment: res.payment });
  } catch (err) {
    return fromUnknown(err);
  }
}

/**
 * After a payment is removed from an auto-debit bill, hold the cycle it paid
 * (and the current one, if that is now due) so auto-settle doesn't immediately record it again: the user is
 * telling us the debit didn't go through.
 */
async function holdAutoDebitCycle(
  userId: string,
  id: string,
  removed: PlainPayment,
): Promise<void> {
  const f = await getFixedById(userId, id);
  if (!f || !f.isAutoDebit) return;
  const today = await userToday(userId);
  const rule = ruleOf(f);
  // The removed payment's own cycle: also right once the bill has ended.
  const paidCycle =
    removed.cycleStart ?? cycleBoundsAt(rule, new Date(removed.paidDate))?.start;
  if (paidCycle) await addHeldCycle(userId, id, new Date(paidCycle));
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
    await holdAutoDebitCycle(user.id, id, deleted);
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
    await holdAutoDebitCycle(user.id, fixedExpenseId, deleted);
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

/** Payments that were due in an earlier cycle and never recorded. */
export async function fetchMissedPayments(): Promise<MissedPayment[]> {
  const user = await requireUser();
  const { timeZone } = await getSettings(user.id);
  return loadMissedPayments(user.id, await listFixed(user.id), timeZone);
}

/** The bill and cycle, only if the server also considers it missed. */
async function findMissed(
  userId: string,
  id: string,
  cycleStart: unknown,
): Promise<MissedPayment | null> {
  const day = normalizeDateInput(cycleStart);
  const f = await getFixedById(userId, id);
  if (!day || !f) return null;
  const { timeZone } = await getSettings(userId);
  const missed = await loadMissedPayments(userId, [f], timeZone);
  return missed.find((m) => new Date(m.cycleStart).getTime() === day.getTime()) ?? null;
}

/**
 * Record a missed payment, dated on its due date, so it counts in the month
 * it belonged to and never makes the current cycle look paid. Only ever on
 * the user's say-so: it changes a past month's total.
 */
export async function recordMissedPaymentAction(
  id: string,
  cycleStart: string,
  amountPaise: number,
): Promise<ActionResult<{ payment: PlainPayment }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return notFound();
  if (!isAmount(amountPaise)) {
    return fail("VALIDATION", "Enter an amount above zero", "amountPaise");
  }
  try {
    const missed = await findMissed(user.id, id, cycleStart);
    if (!missed) return notMissed();
    const due = new Date(missed.cycleStart);
    const res = await recordPayment(user.id, {
      fixedExpenseId: id,
      paidDate: due,
      cycleStart: due,
      amountPaise,
      note: null,
    });
    if (!res) return notFound();
    if (!res.created) return alreadyPaid();
    refreshDashboard();
    return ok({ payment: res.payment });
  } catch (err) {
    return fromUnknown(err);
  }
}

/** The missed payment never happened: stop asking about it. */
export async function skipMissedPaymentAction(
  id: string,
  cycleStart: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return notFound();
  try {
    const missed = await findMissed(user.id, id, cycleStart);
    if (!missed) return notMissed();
    if (!(await addSkippedCycle(user.id, id, new Date(missed.cycleStart)))) return notFound();
    refreshDashboard();
    return ok({ id });
  } catch (err) {
    return fromUnknown(err);
  }
}

/** Undo for skipMissedPaymentAction. */
export async function unskipMissedPaymentAction(
  id: string,
  cycleStart: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const day = normalizeDateInput(cycleStart);
  if (!isObjectId(id) || !day) return notFound();
  try {
    if (!(await removeSkippedCycle(user.id, id, day))) return notFound();
    refreshDashboard();
    return ok({ id });
  } catch (err) {
    return fromUnknown(err);
  }
}
