import "server-only";
import mongoose from "mongoose";
import {
  SavingsEntry,
  type SavingsEntryDoc,
  type SavingsEntryKind,
} from "@/db/models/SavingsEntry";
import { Recovery } from "@/db/models/Recovery";
import { connectDb } from "@/db/client";
import { lockKey, runInTransaction } from "@/db/transaction";
import { getSettings, liveGoalIds } from "@/db/repositories/settings";
import { foldDeletedGoals } from "@/features/savings/lib/goal-balances";
import { isObjectId } from "@/lib/action-result";
import type { ClientSession } from "mongoose";

export type PlainSavingsEntry = {
  id: string;
  amountPaise: number;
  kind: SavingsEntryKind;
  effectiveDate: Date;
  note: string | null;
  goalId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type Lean = Omit<SavingsEntryDoc, "_id"> & { _id: { toString(): string } };

function toPlain(d: Lean): PlainSavingsEntry {
  return {
    id: d._id.toString(),
    amountPaise: d.amountPaise,
    kind: d.kind,
    effectiveDate: d.effectiveDate,
    note: d.note,
    goalId: d.goalId ?? null,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

function toObjectId(id: string): mongoose.Types.ObjectId {
  return new mongoose.Types.ObjectId(id);
}

export async function listSavings(
  userId: string,
): Promise<PlainSavingsEntry[]> {
  await connectDb();
  const docs = await SavingsEntry.find({ userId })
    .sort({ effectiveDate: -1, createdAt: -1 })
    .lean<Lean[]>()
    .exec();
  return docs.map(toPlain);
}

export async function getSavingsBalance(userId: string): Promise<number> {
  await connectDb();
  const result = await SavingsEntry.aggregate<{ total: number }>([
    { $match: { userId: toObjectId(userId) } },
    { $group: { _id: null, total: { $sum: "$amountPaise" } } },
  ]).exec();
  return result[0]?.total ?? 0;
}

/**
 * Per-goal balance breakdown. Returns a map keyed by `goalId`, with a
 * special `null` key for money in no goal: entries without a goalId, and
 * entries whose goal has since been deleted. Useful for the dashboard's stacked
 * progress strip and the goal-detail page.
 */
export async function getSavingsBalanceByGoal(
  userId: string,
): Promise<Map<string | null, number>> {
  await connectDb();
  const rows = await SavingsEntry.aggregate<{ _id: string | null; total: number }>([
    { $match: { userId: toObjectId(userId) } },
    { $group: { _id: "$goalId", total: { $sum: "$amountPaise" } } },
  ]).exec();
  const { savingsGoals } = await getSettings(userId);
  return foldDeletedGoals(
    rows.map((r) => [r._id ?? null, r.total ?? 0] as const),
    savingsGoals.map((g) => g.id),
  );
}

/**
 * Entries belonging to a single goal, sorted chronologically — used to
 * draw the per-goal trajectory.
 */
export async function listSavingsForGoal(
  userId: string,
  goalId: string,
): Promise<PlainSavingsEntry[]> {
  await connectDb();
  const docs = await SavingsEntry.find({ userId, goalId })
    .sort({ effectiveDate: 1, createdAt: 1 })
    .lean<Lean[]>()
    .exec();
  return docs.map(toPlain);
}

export type NewSavingsInput = {
  amountPaise: number;
  kind: SavingsEntryKind;
  effectiveDate: Date;
  note: string | null;
  goalId?: string | null;
  periodKey?: string | null;
  periodSlot?: number | null;
};

function docOf(userId: string, input: NewSavingsInput) {
  return {
    userId,
    amountPaise: input.amountPaise,
    kind: input.kind,
    effectiveDate: input.effectiveDate,
    note: input.note,
    goalId: input.goalId ?? null,
    periodKey: input.periodKey ?? null,
    periodSlot: input.periodSlot ?? null,
  };
}

/** Insert one entry. Pass `session` to join an outer transaction. */
export async function createSavings(
  userId: string,
  input: NewSavingsInput,
  session?: ClientSession,
): Promise<PlainSavingsEntry> {
  await connectDb();
  const [created] = await SavingsEntry.create([docOf(userId, input)], {
    session: session ?? null,
  });
  return toPlain(created!.toObject<Lean>());
}

/** Lock key serializing balance-checked savings writes for one user. */
export function savingsLockKey(userId: string): string {
  return `savings:${userId}`;
}

async function balanceIn(
  userId: string,
  session: ClientSession,
  goalId?: string | null,
  liveGoals: string[] = [],
): Promise<number> {
  const match: Record<string, unknown> = { userId: toObjectId(userId) };
  // Unallocated also holds the money of goals that were deleted.
  if (goalId === null) match.goalId = { $nin: liveGoals };
  else if (goalId !== undefined) match.goalId = goalId;
  const [row] = await SavingsEntry.aggregate<{ total: number }>([
    { $match: match },
    { $group: { _id: null, total: { $sum: "$amountPaise" } } },
  ])
    .session(session)
    .exec();
  return row?.total ?? 0;
}

export type BalanceCheckedResult =
  | { ok: true; entry: PlainSavingsEntry }
  | { ok: false; reason: "INSUFFICIENT_BALANCE"; balancePaise: number }
  | { ok: false; reason: "ALREADY_RECORDED" }
  | { ok: false; reason: "UNKNOWN_GOAL" };

/**
 * Insert a debit only if the balance still covers it, atomically: the
 * per-user lock makes concurrent withdrawals / covers serialize, so two
 * requests can't both pass the check and overdraw.
 *
 * `scope: "goal"` checks the entry's own goal bucket (null = unallocated,
 * deleted goals' money included);
 * `scope: "total"` checks the overall balance. With `period`, the entry is
 * also recorded at most once per (kind, month) — legacy rows included —
 * backed by the partial unique index on SavingsEntry.
 */
export async function createDebitIfCovered(
  userId: string,
  input: Omit<NewSavingsInput, "periodKey" | "periodSlot">,
  scope: "goal" | "total",
  period?: PeriodWindow,
): Promise<BalanceCheckedResult> {
  if (input.amountPaise >= 0) throw new Error("debit must be negative");
  return runInTransaction(async (session) => {
    await lockKey(savingsLockKey(userId), session);
    if (period) {
      const dupe = await SavingsEntry.exists(
        periodFilter(userId, input.kind, period),
      ).session(session);
      if (dupe) return { ok: false, reason: "ALREADY_RECORDED" } as const;
    }
    const goalId = input.goalId ?? null;
    const goals = scope === "goal" ? await liveGoalIds(userId, session) : [];
    if (scope === "goal" && goalId !== null && !goals.includes(goalId)) {
      return { ok: false, reason: "UNKNOWN_GOAL" } as const;
    }
    const balance = await balanceIn(
      userId,
      session,
      scope === "goal" ? goalId : undefined,
      goals,
    );
    if (balance + input.amountPaise < 0) {
      return {
        ok: false,
        reason: "INSUFFICIENT_BALANCE",
        balancePaise: balance,
      } as const;
    }
    const entry = await createSavings(
      userId,
      {
        ...input,
        periodKey: period?.periodKey ?? null,
        periodSlot: period ? 0 : null,
      },
      session,
    );
    return { ok: true, entry } as const;
  });
}

export type PeriodWindow = {
  start: Date;
  /** Exclusive. */
  nextStart: Date;
  /** "YYYY-MM" */
  periodKey: string;
};

function periodFilter(
  userId: string,
  kind: SavingsEntryKind,
  w: PeriodWindow,
): Record<string, unknown> {
  // New rows carry periodKey; legacy rows are matched by date.
  return {
    userId,
    kind,
    $or: [
      { periodKey: w.periodKey },
      {
        periodKey: null,
        effectiveDate: { $gte: w.start, $lt: w.nextStart },
      },
    ],
  };
}

/**
 * Record a month-end sweep as one entry per allocation, all-or-nothing,
 * exactly once per month: an existing sweep (new or legacy) short-circuits,
 * and the unique (userId, kind, periodKey, periodSlot) index rejects a
 * concurrent duplicate (surfaces as E11000 to the caller).
 */
export async function recordMonthSweep(
  userId: string,
  window: PeriodWindow,
  entries: Omit<NewSavingsInput, "kind" | "periodKey" | "periodSlot">[],
): Promise<{ ok: true; entries: PlainSavingsEntry[] } | { ok: false; reason: "ALREADY_SWEPT" }> {
  if (entries.length === 0) throw new Error("no sweep entries");
  return runInTransaction(async (session) => {
    const dupe = await SavingsEntry.exists(
      periodFilter(userId, "month_surplus", window),
    ).session(session);
    if (dupe) return { ok: false, reason: "ALREADY_SWEPT" } as const;
    const docs = entries.map((e, i) =>
      docOf(userId, {
        ...e,
        kind: "month_surplus",
        periodKey: window.periodKey,
        periodSlot: i,
      }),
    );
    const created = await SavingsEntry.insertMany(docs, { session });
    return {
      ok: true,
      entries: created.map((d) => toPlain(d.toObject<Lean>())),
    } as const;
  });
}

/**
 * Delete an entry. If it was a receivable recovery's savings deposit, the
 * recovery is unlinked in the same transaction so it no longer claims a
 * deposit that doesn't exist.
 */
export async function deleteSavings(
  userId: string,
  id: string,
): Promise<boolean> {
  if (!isObjectId(id)) return false;
  return runInTransaction(async (session) => {
    const res = await SavingsEntry.deleteOne(
      { _id: id, userId },
      { session },
    ).exec();
    if (res.deletedCount !== 1) return false;
    await Recovery.updateMany(
      { userId, savingsEntryId: id },
      { $set: { savingsEntryId: null, toSavings: false } },
      { session },
    ).exec();
    return true;
  });
}

export async function hasMonthSurplus(
  userId: string,
  window: PeriodWindow,
): Promise<boolean> {
  await connectDb();
  return (
    (await SavingsEntry.exists(
      periodFilter(userId, "month_surplus", window),
    )) !== null
  );
}

export async function hasMonthCover(
  userId: string,
  window: PeriodWindow,
): Promise<boolean> {
  await connectDb();
  return (
    (await SavingsEntry.exists(
      periodFilter(userId, "month_cover", window),
    )) !== null
  );
}

/** Net savings delta for [start, endExclusive). */
export async function sumSavingsInRange(
  userId: string,
  start: Date,
  endExclusive: Date,
): Promise<number> {
  await connectDb();
  const result = await SavingsEntry.aggregate<{ total: number }>([
    {
      $match: {
        userId: toObjectId(userId),
        effectiveDate: { $gte: start, $lt: endExclusive },
      },
    },
    { $group: { _id: null, total: { $sum: "$amountPaise" } } },
  ]).exec();
  return result[0]?.total ?? 0;
}

export type SavingsYearAggregate = {
  /** 12 entries (Jan..Dec) of net delta in paise. */
  monthly: number[];
  /** Count of `month_surplus` entries in the year. */
  sweepsCount: number;
  /** Total entries in the year — used for "hasData" gating. */
  totalCount: number;
};

/**
 * Single aggregation that powers Year-in-Review without pulling the
 * entire savings collection. Buckets entries by month index (1..12 in
 * Mongo's `$month`, normalized to 0..11 here) and counts sweeps in one
 * pipeline.
 */
export async function savingsAggregateForYear(
  userId: string,
  year: number,
): Promise<SavingsYearAggregate> {
  await connectDb();
  const start = new Date(Date.UTC(year, 0, 1));
  const endExclusive = new Date(Date.UTC(year + 1, 0, 1));

  const rows = await SavingsEntry.aggregate<{
    _id: { month: number; kind: SavingsEntryKind };
    total: number;
    count: number;
  }>([
    {
      $match: {
        userId: toObjectId(userId),
        effectiveDate: { $gte: start, $lt: endExclusive },
      },
    },
    {
      $group: {
        _id: { month: { $month: "$effectiveDate" }, kind: "$kind" },
        total: { $sum: "$amountPaise" },
        count: { $sum: 1 },
      },
    },
  ]).exec();

  const monthly = new Array<number>(12).fill(0);
  let sweepsCount = 0;
  let totalCount = 0;
  for (const r of rows) {
    const idx = r._id.month - 1;
    if (idx >= 0 && idx < 12) monthly[idx] = (monthly[idx] ?? 0) + (r.total ?? 0);
    if (r._id.kind === "month_surplus") sweepsCount += r.count ?? 0;
    totalCount += r.count ?? 0;
  }
  return { monthly, sweepsCount, totalCount };
}
