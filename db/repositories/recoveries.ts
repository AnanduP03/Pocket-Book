import "server-only";
import mongoose from "mongoose";
import { Recovery, type RecoveryDoc } from "@/db/models/Recovery";
import { Receivable } from "@/db/models/Receivable";
import { SavingsEntry } from "@/db/models/SavingsEntry";
import { connectDb } from "@/db/client";
import {
  isDuplicateKeyError,
  lockKey,
  runInTransaction,
} from "@/db/transaction";
import { receivableLockKey } from "@/db/repositories/receivables";
import { createSavings } from "@/db/repositories/savings";
import { isObjectId } from "@/lib/action-result";

export type PlainRecovery = {
  id: string;
  receivableId: string;
  amountPaise: number;
  recoveredDate: Date;
  toSavings: boolean;
  savingsEntryId: string | null;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type Lean = Omit<RecoveryDoc, "_id" | "userId" | "receivableId"> & {
  _id: { toString(): string };
  userId: { toString(): string };
  receivableId: { toString(): string };
};

function toPlain(d: Lean): PlainRecovery {
  return {
    id: d._id.toString(),
    receivableId: d.receivableId.toString(),
    amountPaise: d.amountPaise,
    recoveredDate: d.recoveredDate,
    toSavings: d.toSavings,
    savingsEntryId: d.savingsEntryId ?? null,
    note: d.note,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

export async function listRecoveriesFor(
  userId: string,
  receivableId: string,
): Promise<PlainRecovery[]> {
  await connectDb();
  const docs = await Recovery.find({ userId, receivableId })
    .sort({ recoveredDate: -1, createdAt: -1 })
    .lean<Lean[]>()
    .exec();
  return docs.map(toPlain);
}

/** Every repayment, newest first (for the export). */
export async function listAllRecoveries(userId: string): Promise<PlainRecovery[]> {
  await connectDb();
  const docs = await Recovery.find({ userId })
    .sort({ recoveredDate: -1, createdAt: -1 })
    .lean<Lean[]>()
    .exec();
  return docs.map(toPlain);
}

export type RecordRecoveryInput = {
  /** Paise to record, or "outstanding" to settle whatever is left. */
  amountPaise: number | "outstanding";
  recoveredDate: Date;
  toSavings: boolean;
  savingsGoalId: string | null;
  note: string | null;
  /** Optional client idempotency key. */
  requestId: string | null;
};

export type RecordRecoveryResult =
  | { ok: true; recovery: PlainRecovery; replayed: boolean }
  | { ok: false; reason: "NOT_FOUND" }
  | { ok: false; reason: "ALREADY_SETTLED" }
  | { ok: false; reason: "OVER_OUTSTANDING"; outstandingPaise: number };

async function findByRequestId(
  userId: string,
  requestId: string,
): Promise<PlainRecovery | null> {
  const doc = await Recovery.findOne({ userId, requestId })
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

/**
 * Record money coming back, atomically: re-reads the outstanding amount
 * under a per-receivable lock, rejects anything above it, and creates the
 * optional savings deposit + the recovery (with `savingsEntryId` pointing
 * at the deposit) in the same transaction. Idempotent on `requestId`.
 */
export async function recordRecovery(
  userId: string,
  receivableId: string,
  input: RecordRecoveryInput,
): Promise<RecordRecoveryResult> {
  if (!isObjectId(receivableId)) return { ok: false, reason: "NOT_FOUND" };
  try {
    return await runInTransaction<RecordRecoveryResult>(async (session) => {
      await lockKey(receivableLockKey(receivableId), session);
      if (input.requestId) {
        const prior = await Recovery.findOne({
          userId,
          requestId: input.requestId,
        })
          .session(session)
          .lean<Lean | null>()
          .exec();
        if (prior) return { ok: true, recovery: toPlain(prior), replayed: true };
      }
      const receivable = await Receivable.findOne({ _id: receivableId, userId })
        .select({ principalPaise: 1, counterparty: 1 })
        .session(session)
        .lean<{ principalPaise: number; counterparty: string } | null>()
        .exec();
      if (!receivable) return { ok: false, reason: "NOT_FOUND" };

      const [sum] = await Recovery.aggregate<{ total: number }>([
        {
          $match: {
            userId: new mongoose.Types.ObjectId(userId),
            receivableId: new mongoose.Types.ObjectId(receivableId),
          },
        },
        { $group: { _id: null, total: { $sum: "$amountPaise" } } },
      ])
        .session(session)
        .exec();
      const outstanding = receivable.principalPaise - (sum?.total ?? 0);
      if (outstanding <= 0) return { ok: false, reason: "ALREADY_SETTLED" };
      const amount =
        input.amountPaise === "outstanding" ? outstanding : input.amountPaise;
      if (amount > outstanding) {
        return {
          ok: false,
          reason: "OVER_OUTSTANDING",
          outstandingPaise: outstanding,
        };
      }

      let savingsEntryId: string | null = null;
      if (input.toSavings) {
        const entry = await createSavings(
          userId,
          {
            amountPaise: amount,
            kind: "manual_deposit",
            effectiveDate: input.recoveredDate,
            note: `Recovered: ${receivable.counterparty}`,
            goalId: input.savingsGoalId,
          },
          session,
        );
        savingsEntryId = entry.id;
      }

      const [created] = await Recovery.create(
        [
          {
            userId,
            receivableId,
            amountPaise: amount,
            recoveredDate: input.recoveredDate,
            toSavings: input.toSavings,
            savingsEntryId,
            note: input.note,
            requestId: input.requestId,
          },
        ],
        { session },
      );
      return {
        ok: true,
        recovery: toPlain(created!.toObject<Lean>()),
        replayed: false,
      };
    });
  } catch (err) {
    if (input.requestId && isDuplicateKeyError(err)) {
      const prior = await findByRequestId(userId, input.requestId);
      if (prior) return { ok: true, recovery: prior, replayed: true };
    }
    throw err;
  }
}

export async function getRecoveryById(
  userId: string,
  id: string,
): Promise<PlainRecovery | null> {
  await connectDb();
  const doc = await Recovery.findOne({ _id: id, userId })
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

/** Delete a recovery and reverse its savings deposit (if any) atomically. */
export async function deleteRecovery(
  userId: string,
  id: string,
): Promise<boolean> {
  if (!isObjectId(id)) return false;
  return runInTransaction(async (session) => {
    const doc = await Recovery.findOneAndDelete({ _id: id, userId }, { session })
      .lean<Lean | null>()
      .exec();
    if (!doc) return false;
    if (doc.savingsEntryId && isObjectId(doc.savingsEntryId)) {
      await SavingsEntry.deleteOne(
        { _id: doc.savingsEntryId, userId },
        { session },
      ).exec();
    }
    return true;
  });
}

/** Sum of all recoveries for one receivable — used to recompute outstanding
 *  after a single-item mutation. */
export async function sumRecoveredFor(
  userId: string,
  receivableId: string,
): Promise<number> {
  await connectDb();
  if (!isObjectId(receivableId)) return 0;
  const [row] = await Recovery.aggregate<{ total: number }>([
    {
      $match: {
        userId: new mongoose.Types.ObjectId(userId),
        receivableId: new mongoose.Types.ObjectId(receivableId),
      },
    },
    { $group: { _id: null, total: { $sum: "$amountPaise" } } },
  ]).exec();
  return row?.total ?? 0;
}
