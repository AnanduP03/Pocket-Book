import "server-only";
import mongoose from "mongoose";
import {
  Receivable,
  type ReceivableDoc,
  type ReceivableType,
} from "@/db/models/Receivable";
import { Recovery } from "@/db/models/Recovery";
import { connectDb } from "@/db/client";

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
  "id" | "createdAt" | "updatedAt" | "writtenOff"
> & { writtenOff?: boolean };

export async function createReceivable(
  userId: string,
  input: NewReceivableInput,
): Promise<PlainReceivable> {
  await connectDb();
  const created = await Receivable.create({
    ...input,
    userId,
    writtenOff: input.writtenOff ?? false,
  });
  return toPlain(created.toObject() as unknown as Lean);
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

/** Delete a receivable and cascade-delete its recoveries.
 *  Best-effort cascade (no transaction) so it works on a standalone mongod —
 *  MongoDB transactions require a replica set. Parent is removed first; a
 *  crash mid-cascade could leave orphan recoveries, which are harmless (they
 *  surface nowhere without their parent) and cleared on next delete. */
export async function deleteReceivable(
  userId: string,
  id: string,
): Promise<boolean> {
  await connectDb();
  const res = await Receivable.deleteOne({ _id: id, userId }).exec();
  if (res.deletedCount !== 1) return false;
  await Recovery.deleteMany({ receivableId: id, userId }).exec();
  return true;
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
