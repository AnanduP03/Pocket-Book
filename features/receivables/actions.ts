"use server";

import { receivableInputSchema, recoveryInputSchema } from "./schema";
import {
  createReceivable,
  deleteReceivable,
  getReceivableById,
  listReceivables,
  setWrittenOff,
  sumRecoveredByReceivable,
  updateReceivable,
  type PlainReceivable,
} from "@/db/repositories/receivables";
import {
  createRecovery,
  deleteRecovery,
  getRecoveryById,
  listRecoveriesFor,
  sumRecoveredFor,
  type PlainRecovery,
} from "@/db/repositories/recoveries";
import { createSavings, deleteSavings } from "@/db/repositories/savings";
import { requireUser } from "@/lib/auth/server";

type Ok<T> = { ok: true; data: T };
type Fail = {
  ok: false;
  error: { code: string; message: string; field?: string | undefined };
};
export type ActionResult<T> = Ok<T> | Fail;

function fromUnknown(err: unknown): Fail {
  const message = err instanceof Error ? err.message : "Unexpected error";
  return { ok: false, error: { code: "UNKNOWN", message } };
}

function fromValidation(error: {
  issues: { path: PropertyKey[]; message: string }[];
}): Fail {
  const first = error.issues[0];
  return {
    ok: false,
    error: {
      code: "VALIDATION",
      field: typeof first?.path[0] === "string" ? first.path[0] : undefined,
      message: first?.message ?? "Invalid input",
    },
  };
}

const notFound: Fail = {
  ok: false,
  error: { code: "NOT_FOUND", message: "Receivable not found" },
};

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

/**
 * Record money coming back. If `toSavings` is set, also create a savings
 * deposit and remember its id on the recovery so a later delete can reverse it.
 */
export async function addRecoveryAction(
  receivableId: string,
  raw: unknown,
): Promise<ActionResult<PlainRecovery>> {
  const user = await requireUser();
  const parsed = recoveryInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);

  try {
    const receivable = await getReceivableById(user.id, receivableId);
    if (!receivable) return notFound;

    let savingsEntryId: string | null = null;
    if (parsed.data.toSavings) {
      const entry = await createSavings(user.id, {
        amountPaise: parsed.data.amountPaise,
        kind: "manual_deposit",
        effectiveDate: parsed.data.recoveredDate,
        note: `Recovered: ${receivable.counterparty}`,
        goalId: parsed.data.savingsGoalId ?? null,
      });
      savingsEntryId = entry.id;
    }

    const recovery = await createRecovery(user.id, {
      receivableId,
      amountPaise: parsed.data.amountPaise,
      recoveredDate: parsed.data.recoveredDate,
      toSavings: parsed.data.toSavings,
      savingsEntryId,
      note: parsed.data.note,
    });
    return { ok: true, data: recovery };
  } catch (err) {
    return fromUnknown(err);
  }
}

export type SettleOptions = {
  toSavings: boolean;
  savingsGoalId?: string | null;
  recoveredDate?: Date;
};

/** Convenience: record a single recovery for the full outstanding amount. */
export async function settleInFullAction(
  id: string,
  opts: SettleOptions,
): Promise<ActionResult<PlainRecovery>> {
  const user = await requireUser();
  try {
    const receivable = await getReceivableById(user.id, id);
    if (!receivable) return notFound;

    const recovered = await sumRecoveredFor(user.id, id);
    const outstanding = receivable.principalPaise - recovered;
    if (outstanding <= 0) {
      return {
        ok: false,
        error: { code: "ALREADY_SETTLED", message: "Nothing left to settle" },
      };
    }

    return addRecoveryAction(id, {
      amountPaise: outstanding,
      recoveredDate: opts.recoveredDate ?? new Date(),
      toSavings: opts.toSavings,
      savingsGoalId: opts.savingsGoalId ?? null,
      note: null,
    });
  } catch (err) {
    return fromUnknown(err);
  }
}

/** Delete a recovery, reversing its savings deposit if it had one. */
export async function deleteRecoveryAction(
  recoveryId: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  try {
    const recovery = await getRecoveryById(user.id, recoveryId);
    if (!recovery) {
      return { ok: false, error: { code: "NOT_FOUND", message: "Recovery not found" } };
    }
    if (recovery.savingsEntryId) {
      await deleteSavings(user.id, recovery.savingsEntryId);
    }
    const deleted = await deleteRecovery(user.id, recoveryId);
    if (!deleted) {
      return { ok: false, error: { code: "NOT_FOUND", message: "Recovery not found" } };
    }
    return { ok: true, data: { id: recoveryId } };
  } catch (err) {
    return fromUnknown(err);
  }
}
