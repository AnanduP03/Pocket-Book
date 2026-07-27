import "server-only";
import { Recovery, type RecoveryDoc } from "@/db/models/Recovery";
import { connectDb } from "@/db/client";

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

export type NewRecoveryInput = {
  receivableId: string;
  amountPaise: number;
  recoveredDate: Date;
  toSavings: boolean;
  savingsEntryId: string | null;
  note: string | null;
};

export async function createRecovery(
  userId: string,
  input: NewRecoveryInput,
): Promise<PlainRecovery> {
  await connectDb();
  const created = await Recovery.create({ ...input, userId });
  return toPlain(created.toObject() as unknown as Lean);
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

export async function deleteRecovery(
  userId: string,
  id: string,
): Promise<boolean> {
  await connectDb();
  const res = await Recovery.deleteOne({ _id: id, userId }).exec();
  return res.deletedCount === 1;
}

/** Sum of all recoveries for one receivable — used to recompute outstanding
 *  after a single-item mutation. */
export async function sumRecoveredFor(
  userId: string,
  receivableId: string,
): Promise<number> {
  await connectDb();
  const docs = await Recovery.find({ userId, receivableId })
    .select("amountPaise")
    .lean<{ amountPaise: number }[]>()
    .exec();
  return docs.reduce((s, d) => s + d.amountPaise, 0);
}
