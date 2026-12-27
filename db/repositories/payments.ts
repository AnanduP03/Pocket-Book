import "server-only";
import {
  ExpensePayment,
  type ExpensePaymentDoc,
} from "@/db/models/ExpensePayment";
import { FixedExpense } from "@/db/models/FixedExpense";
import { connectDb } from "@/db/client";
import { isDuplicateKeyError, runInTransaction } from "@/db/transaction";

export type PlainPayment = {
  id: string;
  fixedExpenseId: string;
  paidDate: Date;
  /** Start of the cycle this payment settles; null on legacy rows. */
  cycleStart: Date | null;
  amountPaise: number;
  note: string | null;
  usedThisCycle: boolean | null;
  /** The card it was charged to when recorded; null = the bank. */
  cardId?: string | null;
  /** The group its bill was in when recorded. */
  groupId?: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type Lean = Omit<ExpensePaymentDoc, "_id" | "fixedExpenseId" | "cardId" | "groupId"> & {
  cardId?: { toString(): string } | null;
  groupId?: { toString(): string } | null;
  _id: { toString(): string };
  fixedExpenseId: { toString(): string };
};

function toPlain(p: Lean): PlainPayment {
  return {
    id: p._id.toString(),
    fixedExpenseId: p.fixedExpenseId.toString(),
    paidDate: p.paidDate,
    cycleStart: p.cycleStart ?? null,
    amountPaise: p.amountPaise,
    note: p.note,
    usedThisCycle: p.usedThisCycle ?? null,
    cardId: p.cardId ? p.cardId.toString() : null,
    groupId: p.groupId ? p.groupId.toString() : null,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

export async function listPaymentsFor(
  userId: string,
  fixedExpenseId: string,
): Promise<PlainPayment[]> {
  await connectDb();
  const docs = await ExpensePayment.find({ userId, fixedExpenseId })
    .sort({ paidDate: -1, createdAt: -1 })
    .lean<Lean[]>()
    .exec();
  return docs.map(toPlain);
}

/** Payments for the given expenses paid in [start, endExclusive). */
export async function listPaymentsForRange(
  userId: string,
  fixedExpenseIds: string[],
  start: Date,
  endExclusive: Date,
): Promise<PlainPayment[]> {
  if (fixedExpenseIds.length === 0) return [];
  await connectDb();
  const docs = await ExpensePayment.find({
    userId,
    fixedExpenseId: { $in: fixedExpenseIds },
    paidDate: { $gte: start, $lt: endExclusive },
  })
    .lean<Lean[]>()
    .exec();
  return docs.map(toPlain);
}

const DAY_MS = 86_400_000;

/**
 * Payments whose spend may belong to [start, endExclusive): rows with a
 * stored `cycleStart` in the window, rows paid in the window (a late
 * payment for an earlier cycle counts in the month it was paid), plus
 * legacy rows (no cycleStart) paid up to 31 days after it. Callers
 * attribute each row precisely with `paymentSpendDate` from
 * features/fixed/lib/fixed-spend.ts.
 */
export async function listPaymentsAttributedToRange(
  userId: string,
  start: Date,
  endExclusive: Date,
): Promise<PlainPayment[]> {
  await connectDb();
  const docs = await ExpensePayment.find({
    userId,
    $or: [
      { cycleStart: { $gte: start, $lt: endExclusive } },
      { paidDate: { $gte: start, $lt: endExclusive } },
      {
        cycleStart: null,
        paidDate: {
          $gte: start,
          $lt: new Date(endExclusive.getTime() + 31 * DAY_MS),
        },
      },
    ],
  })
    .lean<Lean[]>()
    .exec();
  return docs.map(toPlain);
}

export async function listAllPayments(userId: string): Promise<PlainPayment[]> {
  await connectDb();
  const docs = await ExpensePayment.find({ userId })
    .sort({ paidDate: -1 })
    .lean<Lean[]>()
    .exec();
  return docs.map(toPlain);
}

export type NewPaymentInput = {
  fixedExpenseId: string;
  paidDate: Date;
  /** Cycle this payment settles. Null only when the expense has no cycle
   *  at `paidDate` (e.g. paid before its start date). */
  cycleStart: Date | null;
  amountPaise: number;
  note: string | null;
  usedThisCycle?: boolean | null;
};

export type RecordPaymentResult = {
  payment: PlainPayment;
  /** False when the cycle was already paid (idempotent replay). */
  created: boolean;
};

/**
 * Record a payment for one cycle and advance the parent's `lastPaidDate`
 * in a single transaction. Idempotent per (expense, cycle): a duplicate
 * submit (unique index E11000) returns the existing payment instead of
 * double-paying. Returns null when the fixed expense doesn't exist.
 */
export async function recordPayment(
  userId: string,
  input: NewPaymentInput,
): Promise<RecordPaymentResult | null> {
  const findExisting = async (): Promise<PlainPayment | null> => {
    if (!input.cycleStart) return null;
    const doc = await ExpensePayment.findOne({
      userId,
      fixedExpenseId: input.fixedExpenseId,
      cycleStart: input.cycleStart,
    })
      .lean<Lean | null>()
      .exec();
    return doc ? toPlain(doc) : null;
  };

  try {
    return await runInTransaction(async (session) => {
      const parent = await FixedExpense.findOneAndUpdate(
        { _id: input.fixedExpenseId, userId },
        // $max: never move lastPaidDate backwards (e.g. paying an older
        // overdue cycle after a newer one).
        { $max: { lastPaidDate: input.paidDate } },
        { session, returnDocument: "after" },
      )
        .select({ _id: 1, cardId: 1, groupId: 1 })
        .lean()
        .exec();
      if (!parent) return null;
      if (input.cycleStart) {
        const existing = await ExpensePayment.findOne({
          userId,
          fixedExpenseId: input.fixedExpenseId,
          cycleStart: input.cycleStart,
        })
          .session(session)
          .lean<Lean | null>()
          .exec();
        if (existing) return { payment: toPlain(existing), created: false };
      }
      const [created] = await ExpensePayment.create(
        [
          {
            ...input,
            usedThisCycle: input.usedThisCycle ?? null,
            cardId: parent.cardId ?? null,
            groupId: parent.groupId ?? null,
            userId,
          },
        ],
        { session },
      );
      return {
        payment: toPlain(created!.toObject<Lean>()),
        created: true,
      };
    });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      const existing = await findExisting();
      if (existing) return { payment: existing, created: false };
    }
    throw err;
  }
}

export async function deletePayment(
  userId: string,
  id: string,
): Promise<boolean> {
  await connectDb();
  const res = await ExpensePayment.deleteOne({ _id: id, userId }).exec();
  return res.deletedCount === 1;
}

export async function getMostRecentPaymentFor(
  userId: string,
  fixedExpenseId: string,
): Promise<PlainPayment | null> {
  await connectDb();
  const doc = await ExpensePayment.findOne({ userId, fixedExpenseId })
    .sort({ paidDate: -1, createdAt: -1 })
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

/** `deleted` is the payment that was removed, or null when there was none. */
export type RemovedPayment = {
  deleted: PlainPayment | null;
  nextPaidDate: Date | null;
};

/**
 * Atomically delete the most recent payment for a fixed expense and
 * resync `lastPaidDate` on the parent. Replaces a delete-then-read
 * pattern that had a race window where a concurrent createPayment
 * could leak its `paidDate` into `lastPaidDate`.
 */
export async function unmarkLatestPayment(
  userId: string,
  fixedExpenseId: string,
): Promise<RemovedPayment> {
  await connectDb();
  const session = await ExpensePayment.startSession();
  try {
    let deleted: PlainPayment | null = null;
    let nextPaidDate: Date | null = null;
    await session.withTransaction(async () => {
      deleted = null;
      const top = await ExpensePayment.find({ userId, fixedExpenseId })
        .sort({ paidDate: -1, createdAt: -1 })
        .limit(2)
        .session(session)
        .lean<Lean[]>()
        .exec();
      if (top.length === 0) return;
      const latest = top[0]!;
      const second = top[1] ?? null;
      const delRes = await ExpensePayment.deleteOne(
        { _id: latest._id.toString(), userId },
        { session },
      ).exec();
      if (delRes.deletedCount !== 1) return;
      deleted = toPlain(latest);
      nextPaidDate = second?.paidDate ?? null;
      await FixedExpense.updateOne(
        { _id: fixedExpenseId, userId },
        { lastPaidDate: nextPaidDate },
        { session },
      ).exec();
    });
    return { deleted, nextPaidDate };
  } finally {
    await session.endSession();
  }
}

/**
 * Atomically delete a specific payment and resync `lastPaidDate` on the
 * parent fixed expense. Same race fix as unmarkLatestPayment but used
 * by the payment-history list where the user picks which one to remove.
 */
export async function removePaymentAndResync(
  userId: string,
  paymentId: string,
  fixedExpenseId: string,
): Promise<RemovedPayment> {
  await connectDb();
  const session = await ExpensePayment.startSession();
  try {
    let deleted: PlainPayment | null = null;
    let nextPaidDate: Date | null = null;
    await session.withTransaction(async () => {
      deleted = null;
      const removed = await ExpensePayment.findOneAndDelete(
        { _id: paymentId, userId, fixedExpenseId },
        { session },
      )
        .lean<Lean | null>()
        .exec();
      if (!removed) return;
      deleted = toPlain(removed);
      const next = await ExpensePayment.findOne({ userId, fixedExpenseId })
        .sort({ paidDate: -1, createdAt: -1 })
        .session(session)
        .lean<Lean | null>()
        .exec();
      nextPaidDate = next?.paidDate ?? null;
      await FixedExpense.updateOne(
        { _id: fixedExpenseId, userId },
        { lastPaidDate: nextPaidDate },
        { session },
      ).exec();
    });
    return { deleted, nextPaidDate };
  } finally {
    await session.endSession();
  }
}

/**
 * Bulk-record payments for several fixed expenses with the same paid
 * date — used by the auto-debit confirmation flow. One transaction does
 * the inserts + lastPaidDate updates so partial failures don't leave
 * half-confirmed bills behind. Cycles that already have a payment are
 * skipped, and a concurrent duplicate (E11000) retries once against the
 * committed state, so replays are idempotent.
 */
export async function bulkRecordPayments(
  userId: string,
  items: {
    fixedExpenseId: string;
    cycleStart: Date | null;
    amountPaise: number;
    note: string | null;
  }[],
  paidDate: Date,
): Promise<{ inserted: number }> {
  if (items.length === 0) return { inserted: 0 };
  const attempt = () =>
    runInTransaction(async (session) => {
      const keyed = items.filter((it) => it.cycleStart);
      const existing = keyed.length
        ? await ExpensePayment.find({
            userId,
            $or: keyed.map((it) => ({
              fixedExpenseId: it.fixedExpenseId,
              cycleStart: it.cycleStart,
            })),
          })
            .select({ fixedExpenseId: 1, cycleStart: 1 })
            .session(session)
            .lean<{ fixedExpenseId: { toString(): string }; cycleStart: Date }[]>()
            .exec()
        : [];
      const paid = new Set(
        existing.map(
          (e) => `${e.fixedExpenseId.toString()}:${e.cycleStart.getTime()}`,
        ),
      );
      const fresh = items.filter(
        (it) =>
          !it.cycleStart ||
          !paid.has(`${it.fixedExpenseId}:${it.cycleStart.getTime()}`),
      );
      if (fresh.length === 0) return 0;
      const bills = await FixedExpense.find({ userId, _id: { $in: fresh.map((it) => it.fixedExpenseId) } })
        .select({ cardId: 1, groupId: 1 })
        .session(session)
        .lean()
        .exec();
      const billOf = new Map(bills.map((b) => [b._id.toString(), b]));
      await ExpensePayment.insertMany(
        fresh.map((it) => ({
          userId,
          fixedExpenseId: it.fixedExpenseId,
          paidDate,
          cycleStart: it.cycleStart,
          amountPaise: it.amountPaise,
          note: it.note,
          usedThisCycle: null,
          cardId: billOf.get(it.fixedExpenseId)?.cardId ?? null,
          groupId: billOf.get(it.fixedExpenseId)?.groupId ?? null,
        })),
        { session },
      );
      await FixedExpense.updateMany(
        { userId, _id: { $in: fresh.map((it) => it.fixedExpenseId) } },
        { $max: { lastPaidDate: paidDate } },
        { session },
      ).exec();
      return fresh.length;
    });
  try {
    return { inserted: await attempt() };
  } catch (err) {
    if (!isDuplicateKeyError(err)) throw err;
    return { inserted: await attempt() };
  }
}
