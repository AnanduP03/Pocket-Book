import "server-only";
import mongoose from "mongoose";
import {
  Receivable,
  type ReceivableDoc,
  type ReceivableType,
} from "@/db/models/Receivable";
import { Recovery } from "@/db/models/Recovery";
import { SavingsEntry } from "@/db/models/SavingsEntry";
import { connectDb } from "@/db/client";
import { lockKey, runInTransaction } from "@/db/transaction";
import { isObjectId } from "@/lib/action-result";

export type PlainReceivable = {
  id: string;
  type: ReceivableType;
  counterparty: string;
  purpose: string | null;
  principalPaise: number;
  currency: string;
  dateOut: Date;
  expectedReturnDate: Date | null;
  writtenOff: boolean;
  countsInFreeCash: boolean;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type Lean = Omit<ReceivableDoc, "_id" | "userId"> & {
  _id: { toString(): string };
  userId: { toString(): string };
};

function toPlain(d: Lean): PlainReceivable {
  return {
    id: d._id.toString(),
    type: d.type,
    counterparty: d.counterparty,
    purpose: d.purpose,
    principalPaise: d.principalPaise,
    currency: d.currency,
    dateOut: d.dateOut,
    expectedReturnDate: d.expectedReturnDate,
    writtenOff: d.writtenOff,
    countsInFreeCash: d.countsInFreeCash === true,
    note: d.note,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

export async function listReceivables(
  userId: string,
): Promise<PlainReceivable[]> {
  await connectDb();
  const docs = await Receivable.find({ userId })
    .sort({ dateOut: -1, _id: -1 })
    .lean<Lean[]>()
    .exec();
  return docs.map(toPlain);
}

export async function getReceivableById(
  userId: string,
  id: string,
): Promise<PlainReceivable | null> {
  await connectDb();
  const doc = await Receivable.findOne({ _id: id, userId })
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

export type NewReceivableInput = Omit<
  PlainReceivable,
  "id" | "createdAt" | "updatedAt" | "writtenOff" | "countsInFreeCash"
> & { writtenOff?: boolean; countsInFreeCash?: boolean | undefined };

export async function createReceivable(
  userId: string,
  input: NewReceivableInput,
): Promise<PlainReceivable> {
  await connectDb();
  const created = await Receivable.create({
    ...input,
    userId,
    writtenOff: input.writtenOff ?? false,
    countsInFreeCash: input.countsInFreeCash ?? false,
  });
  return toPlain(created.toObject<Lean>());
}

export type ReceivablePatch = Partial<NewReceivableInput>;

export async function updateReceivable(
  userId: string,
  id: string,
  patch: ReceivablePatch,
): Promise<PlainReceivable | null> {
  await connectDb();
  const doc = await Receivable.findOneAndUpdate({ _id: id, userId }, patch, {
    returnDocument: "after",
    runValidators: true,
  })
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

export async function setWrittenOff(
  userId: string,
  id: string,
  writtenOff: boolean,
): Promise<PlainReceivable | null> {
  await connectDb();
  const doc = await Receivable.findOneAndUpdate(
    { _id: id, userId },
    { writtenOff },
    { returnDocument: "after" },
  )
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

/** Lock key serializing writes to one receivable's recovery ledger. */
export function receivableLockKey(id: string): string {
  return `receivable:${id}`;
}

/**
 * Delete a receivable and cascade, in one transaction: its recoveries and
 * any savings deposits those recoveries created (requires a replica set,
 * see db/client.ts).
 */
export async function deleteReceivable(
  userId: string,
  id: string,
): Promise<boolean> {
  if (!isObjectId(id)) return false;
  return runInTransaction(async (session) => {
    await lockKey(receivableLockKey(id), session);
    const res = await Receivable.deleteOne({ _id: id, userId }, { session }).exec();
    if (res.deletedCount !== 1) return false;
    const linked = await Recovery.find({
      userId,
      receivableId: id,
      savingsEntryId: { $type: "string" },
    })
      .select({ savingsEntryId: 1 })
      .session(session)
      .lean<{ savingsEntryId: string }[]>()
      .exec();
    const entryIds = linked.map((r) => r.savingsEntryId).filter(isObjectId);
    if (entryIds.length > 0) {
      await SavingsEntry.deleteMany(
        { userId, _id: { $in: entryIds } },
        { session },
      ).exec();
    }
    await Recovery.deleteMany({ receivableId: id, userId }, { session }).exec();
    return true;
  });
}

/** Total recovered per receivable, keyed by receivableId — powers the
 *  outstanding calculation and the hero summary in one round-trip. */
export async function sumRecoveredByReceivable(
  userId: string,
): Promise<Map<string, number>> {
  await connectDb();
  const rows = await Recovery.aggregate<{
    _id: mongoose.Types.ObjectId;
    total: number;
  }>([
    { $match: { userId: new mongoose.Types.ObjectId(userId) } },
    { $group: { _id: "$receivableId", total: { $sum: "$amountPaise" } } },
  ]).exec();
  const map = new Map<string, number>();
  for (const r of rows) map.set(r._id.toString(), r.total ?? 0);
  return map;
}
