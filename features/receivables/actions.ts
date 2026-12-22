"use server";

import { receivableInputSchema, recoveryInputSchema } from "./schema";
import {
  createReceivable,
  deleteReceivable,
  listReceivables,
  setWrittenOff,
  sumRecoveredByReceivable,
  updateReceivable,
  type PlainReceivable,
} from "@/db/repositories/receivables";
import { syncReceivableFreeCash } from "@/db/repositories/receivable-links";
import {
  deleteRecovery,
  getRecoveryById,
  listRecoveriesFor,
  recordRecovery,
  type PlainRecovery,
  type RecordRecoveryResult,
} from "@/db/repositories/recoveries";
import { getSettings } from "@/db/repositories/settings";
import {
  fail,
  fromUnknown,
  fromValidation,
  isObjectId,
  ok,
  type ActionResult,
  type Fail,
} from "@/lib/action-result";
import { todayInTimeZone } from "@/lib/format/date";
import { requireUser } from "@/lib/auth/server";
import { refreshDashboard } from "@/lib/revalidate";

export type { ActionResult } from "@/lib/action-result";

const notFound: Fail = fail("NOT_FOUND", "Receivable not found");

/**
 * Bring the item's linked free-cash records ("Lent" spending, "Money back"
 * income) in line after a change. The change itself is already saved, so a
 * failure here says exactly that instead of reporting success.
 */
async function syncFreeCash(userId: string, receivableId: string): Promise<Fail | null> {
  try {
    await syncReceivableFreeCash(userId, receivableId);
    refreshDashboard();
    return null;
  } catch (err) {
    console.error("receivable free-cash sync failed", err);
    return fail(
      "SYNC_FAILED",
      "Saved, but free cash didn't update. Open the item and save again to retry.",
    );
  }
}

// ── Receivables CRUD ────────────────────────────────────────────────────────

export async function fetchReceivables(): Promise<PlainReceivable[]> {
  const user = await requireUser();
  return listReceivables(user.id);
}

/** Total recovered per receivable id — serializable record for React Query. */
export async function fetchRecoveredTotals(): Promise<Record<string, number>> {
  const user = await requireUser();
  const map = await sumRecoveredByReceivable(user.id);
  return Object.fromEntries(map);
}

export async function createReceivableAction(
  raw: unknown,
): Promise<ActionResult<PlainReceivable>> {
  const user = await requireUser();
  const parsed = receivableInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const created = await createReceivable(user.id, parsed.data);
    const syncFail = await syncFreeCash(user.id, created.id);
    if (syncFail) return syncFail;
    return { ok: true, data: created };
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function updateReceivableAction(
  id: string,
  raw: unknown,
): Promise<ActionResult<PlainReceivable>> {
  const user = await requireUser();
  const parsed = receivableInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const updated = await updateReceivable(user.id, id, parsed.data);
    if (!updated) return notFound;
    const syncFail = await syncFreeCash(user.id, id);
    if (syncFail) return syncFail;
    return { ok: true, data: updated };
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function deleteReceivableAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  try {
    const deleted = await deleteReceivable(user.id, id);
    if (!deleted) return notFound;
    // Removes its "Lent" spending and "Money back" income; also refreshes
    // the dashboard (the cascade may have removed savings deposits).
    const syncFail = await syncFreeCash(user.id, id);
    if (syncFail) return syncFail;
    return { ok: true, data: { id } };
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function writeOffAction(
  id: string,
): Promise<ActionResult<PlainReceivable>> {
  const user = await requireUser();
  try {
    const updated = await setWrittenOff(user.id, id, true);
    if (!updated) return notFound;
    return { ok: true, data: updated };
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function unwriteOffAction(
  id: string,
): Promise<ActionResult<PlainReceivable>> {
  const user = await requireUser();
  try {
    const updated = await setWrittenOff(user.id, id, false);
    if (!updated) return notFound;
    return { ok: true, data: updated };
  } catch (err) {
    return fromUnknown(err);
  }
}

// ── Recoveries (child ledger) ───────────────────────────────────────────────

export async function listRecoveriesAction(
  receivableId: string,
): Promise<PlainRecovery[]> {
  const user = await requireUser();
  return listRecoveriesFor(user.id, receivableId);
}

function recoveryFailure(res: Exclude<RecordRecoveryResult, { ok: true }>): Fail {
  switch (res.reason) {
    case "NOT_FOUND":
      return notFound;
    case "ALREADY_SETTLED":
      return fail("ALREADY_SETTLED", "Nothing left to settle");
    case "OVER_OUTSTANDING":
      return fail(
        "OVER_OUTSTANDING",
        "That's more than what's still outstanding.",
        "amountPaise",
      );
  }
}

async function checkGoal(
  userId: string,
  toSavings: boolean,
  goalId: string | null | undefined,
): Promise<Fail | null> {
  if (!toSavings || !goalId) return null;
  const settings = await getSettings(userId);
  return settings.savingsGoals.some((g) => g.id === goalId)
    ? null
    : fail("VALIDATION", "Unknown savings goal.", "savingsGoalId");
}

/**
 * Record money coming back. Capped at the outstanding amount; when
 * `toSavings` is set the savings deposit is created in the same
 * transaction and its id stored on the recovery (`savingsEntryId`) so a
 * later delete reverses it. Pass `requestId` (e.g. crypto.randomUUID()
 * per form submit) to make retries idempotent.
 */
export async function addRecoveryAction(
  receivableId: string,
  raw: unknown,
): Promise<ActionResult<PlainRecovery>> {
  const user = await requireUser();
  if (!isObjectId(receivableId)) return notFound;
  const parsed = recoveryInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const goalFail = await checkGoal(
      user.id,
      parsed.data.toSavings,
      parsed.data.savingsGoalId,
    );
    if (goalFail) return goalFail;
    const res = await recordRecovery(user.id, receivableId, {
      amountPaise: parsed.data.amountPaise,
      recoveredDate: parsed.data.recoveredDate,
      toSavings: parsed.data.toSavings,
      savingsGoalId: parsed.data.savingsGoalId ?? null,
      note: parsed.data.note,
      requestId: parsed.data.requestId ?? null,
    });
    if (!res.ok) return recoveryFailure(res);
    const syncFail = await syncFreeCash(user.id, receivableId);
    if (syncFail) return syncFail;
    return ok(res.recovery);
  } catch (err) {
    return fromUnknown(err);
  }
}

export type SettleOptions = {
  toSavings: boolean;
  savingsGoalId?: string | null;
  recoveredDate?: Date;
};

/** Record a single recovery for whatever is outstanding (computed inside
 *  the transaction, so a double-click can't settle twice). */
export async function settleInFullAction(
  id: string,
  opts: SettleOptions,
): Promise<ActionResult<PlainRecovery>> {
  const user = await requireUser();
  if (!isObjectId(id)) return notFound;
  try {
    const toSavings = opts?.toSavings === true;
    const goalId =
      typeof opts?.savingsGoalId === "string" ? opts.savingsGoalId : null;
    const goalFail = await checkGoal(user.id, toSavings, goalId);
    if (goalFail) return goalFail;
    let recoveredDate: Date;
    if (opts?.recoveredDate instanceof Date && !Number.isNaN(opts.recoveredDate.getTime())) {
      recoveredDate = opts.recoveredDate;
    } else {
      const settings = await getSettings(user.id);
      recoveredDate = todayInTimeZone(settings.timeZone);
    }
    const res = await recordRecovery(user.id, id, {
      amountPaise: "outstanding",
      recoveredDate,
      toSavings,
      savingsGoalId: goalId,
      note: null,
      requestId: null,
    });
    if (!res.ok) return recoveryFailure(res);
    const syncFail = await syncFreeCash(user.id, id);
    if (syncFail) return syncFail;
    return ok(res.recovery);
  } catch (err) {
    return fromUnknown(err);
  }
}

/** Delete a recovery, reversing its savings deposit (same transaction). */
export async function deleteRecoveryAction(
  recoveryId: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  if (!isObjectId(recoveryId)) return fail("NOT_FOUND", "Recovery not found");
  try {
    const existing = await getRecoveryById(user.id, recoveryId);
    const deleted = await deleteRecovery(user.id, recoveryId);
    if (!deleted) return fail("NOT_FOUND", "Recovery not found");
    if (existing) {
      const syncFail = await syncFreeCash(user.id, existing.receivableId);
      if (syncFail) return syncFail;
    } else {
      refreshDashboard();
    }
    return ok({ id: recoveryId });
  } catch (err) {
    return fromUnknown(err);
  }
}
