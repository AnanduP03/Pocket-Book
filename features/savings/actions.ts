"use server";

import { savingsInputSchema } from "./schema";
import {
  createDebitIfCovered,
  createSavings,
  deleteSavings,
  getSavingsBalance,
  listSavings,
  recordMonthSweep,
  type PlainSavingsEntry,
} from "@/db/repositories/savings";
import { getSettings } from "@/db/repositories/settings";
import { isDuplicateKeyError } from "@/db/transaction";
import {
  validateSweepAllocations,
  type PendingSweep,
  type SweepAllocation,
} from "./lib/month-surplus";
import {
  computePendingSweep,
  computeShortfallHint,
} from "./server/month-close";
import {
  fail,
  fromUnknown,
  fromValidation,
  isObjectId,
  ok,
  type ActionResult,
} from "@/lib/action-result";
import { todayInTimeZone } from "@/lib/format/date";
import { requireUser } from "@/lib/auth/server";
import { refreshDashboard } from "@/lib/revalidate";

export type { ActionResult } from "@/lib/action-result";
export type { PendingSweep, ShortfallHint, SweepAllocation } from "./lib/month-surplus";

async function userContext(userId: string) {
  const settings = await getSettings(userId);
  return {
    settings,
    today: todayInTimeZone(settings.timeZone),
    goalIds: new Set(settings.savingsGoals.map((g) => g.id)),
  };
}

export async function fetchSavings(): Promise<PlainSavingsEntry[]> {
  const user = await requireUser();
  return listSavings(user.id);
}

export async function fetchSavingsBalance(): Promise<number> {
  const user = await requireUser();
  return getSavingsBalance(user.id);
}

export async function createDepositAction(
  raw: unknown,
): Promise<ActionResult<PlainSavingsEntry>> {
  const user = await requireUser();
  const parsed = savingsInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const { goalIds } = await userContext(user.id);
    if (parsed.data.goalId !== null && !goalIds.has(parsed.data.goalId)) {
      return fail("VALIDATION", "Unknown savings goal.", "goalId");
    }
    const created = await createSavings(user.id, {
      amountPaise: parsed.data.amountPaise,
      effectiveDate: parsed.data.effectiveDate,
      note: parsed.data.note,
      kind: "manual_deposit",
      goalId: parsed.data.goalId,
    });
    refreshDashboard();
    return ok(created);
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function createWithdrawalAction(
  raw: unknown,
): Promise<ActionResult<PlainSavingsEntry>> {
  const user = await requireUser();
  const parsed = savingsInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const { goalIds } = await userContext(user.id);
    if (parsed.data.goalId !== null && !goalIds.has(parsed.data.goalId)) {
      return fail("VALIDATION", "Unknown savings goal.", "goalId");
    }
    // Checked against the SELECTED bucket's balance (not the grand total),
    // atomically: concurrent withdrawals serialize on a per-user lock.
    const res = await createDebitIfCovered(
      user.id,
      {
        amountPaise: -parsed.data.amountPaise,
        effectiveDate: parsed.data.effectiveDate,
        note: parsed.data.note,
        kind: "manual_withdrawal",
        goalId: parsed.data.goalId,
      },
      "goal",
    );
    if (!res.ok) {
      if (res.reason === "UNKNOWN_GOAL") {
        return fail("VALIDATION", "Unknown savings goal.", "goalId");
      }
      return fail(
        "INSUFFICIENT_BALANCE",
        parsed.data.goalId
          ? "Withdrawal exceeds this goal's balance."
          : "Withdrawal exceeds the unallocated balance.",
        "amountPaise",
      );
    }
    refreshDashboard();
    return ok(res.entry);
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function deleteSavingsAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Entry not found");
  try {
    const deleted = await deleteSavings(user.id, id);
    if (!deleted) return fail("NOT_FOUND", "Entry not found");
    refreshDashboard();
    return ok({ id });
  } catch (err) {
    return fromUnknown(err);
  }
}

/**
 * Sweep last month's surplus into savings.
 *
 * The client's `pending` payload is NOT trusted: the surplus is recomputed
 * server-side from the database for the previous month (in the user's time
 * zone). `pending.monthStart` is only used to detect a stale banner (the
 * month rolled over since it rendered). `allocations` are validated
 * against the stored savings goals and must sum to the server surplus;
 * `goalName` is ignored. Idempotent per month (ALREADY_SWEPT).
 */
export async function sweepMonthSurplusAction(
  pending: Pick<PendingSweep, "monthStart"> | null | undefined,
  allocations?: SweepAllocation[] | null,
): Promise<ActionResult<{ entries: PlainSavingsEntry[] }>> {
  const user = await requireUser();
  try {
    const { settings, today, goalIds } = await userContext(user.id);
    const { window, pending: server } = await computePendingSweep(
      user.id,
      today,
    );
    const claimed =
      pending && typeof pending.monthStart === "string"
        ? new Date(pending.monthStart)
        : null;
    if (claimed && claimed.getTime() !== window.start.getTime()) {
      return fail("STALE", "That month is no longer open for a sweep.");
    }
    if (!server) {
      return fail("NOTHING_TO_SWEEP", "No surplus to sweep for last month.");
    }

    const check = validateSweepAllocations(
      allocations,
      server.surplusPaise,
      goalIds,
    );
    if (!check.ok) return fail("VALIDATION", check.message, "allocations");

    const goalName = new Map(settings.savingsGoals.map((g) => [g.id, g.name]));
    const base = `Month-end sweep — ${window.label}`;
    const entries =
      check.allocations.length > 0
        ? check.allocations.map((a) => ({
            amountPaise: a.amountPaise,
            effectiveDate: window.lastDay,
            note: `${base} · ${goalName.get(a.goalId) ?? "Goal"}`,
            goalId: a.goalId,
          }))
        : [
            {
              amountPaise: server.surplusPaise,
              effectiveDate: window.lastDay,
              note: base,
              goalId: null,
            },
          ];

    const res = await recordMonthSweep(user.id, window, entries);
    if (!res.ok) {
      return fail("ALREADY_SWEPT", "This month has already been swept.");
    }
    refreshDashboard();
    return ok({ entries: res.entries });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return fail("ALREADY_SWEPT", "This month has already been swept.");
    }
    return fromUnknown(err);
  }
}

/**
 * Cover this month's projected shortfall from savings. The coverable
 * amount is recomputed server-side; the request is capped to it (the
 * client value only lets the user cover less). Once per month, and only
 * while the savings balance covers it (checked atomically).
 */
export async function coverMonthShortfallAction(
  amountPaise: number,
): Promise<ActionResult<PlainSavingsEntry>> {
  const user = await requireUser();
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    return fail("VALIDATION", "Amount must be positive.");
  }
  try {
    const { today } = await userContext(user.id);
    const { window, hint } = await computeShortfallHint(user.id, today);
    if (!hint) {
      return fail("NO_SHORTFALL", "There's no shortfall to cover this month.");
    }
    const amount = Math.min(amountPaise, hint.coverablePaise);
    const res = await createDebitIfCovered(
      user.id,
      {
        amountPaise: -amount,
        effectiveDate: today,
        note: "Cover for projected shortfall this month",
        kind: "month_cover",
        goalId: null,
      },
      "total",
      window,
    );
    if (!res.ok) {
      return res.reason === "ALREADY_RECORDED"
        ? fail("ALREADY_COVERED", "Cover already recorded for this month.")
        : fail(
            "INSUFFICIENT_BALANCE",
            "Cover exceeds the current Savings balance.",
          );
    }
    refreshDashboard();
    return ok(res.entry);
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return fail("ALREADY_COVERED", "Cover already recorded for this month.");
    }
    return fromUnknown(err);
  }
}
