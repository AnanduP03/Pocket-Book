import "server-only";
import { cache } from "react";
import {
  FixedExpense,
  type FixedExpenseDoc,
  type IntervalUnit,
} from "@/db/models/FixedExpense";
import { ExpensePayment } from "@/db/models/ExpensePayment";
import { connectDb } from "@/db/client";

export type PlainFixedExpense = {
  id: string;
  name: string;
  amountPaise: number;
  categoryId: string;
  isActive: boolean;
  isAutoDebit: boolean;
  startDate: Date;
  intervalValue: number;
  intervalUnit: IntervalUnit;
  endDate: Date | null;
  lastPaidDate: Date | null;
  skippedCycles: Date[];
  /** Cycles the user un-paid on an auto-debit bill (auto-settle skips). */
  heldCycles?: Date[];
  /** Earliest day a missed cycle may end on (after a pause / reschedule). */
  missedFrom?: Date | null;
  note: string | null;
  /** Charged to this card; null = paid from the bank. */
  cardId?: string | null;
  /** Its payments count towards this group; null = none. */
  groupId?: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type Lean = Omit<FixedExpenseDoc, "_id" | "categoryId"> & {
  _id: { toString(): string };
  categoryId: { toString(): string };
};

function toPlain(d: Lean): PlainFixedExpense {
  return {
    id: d._id.toString(),
    name: d.name,
    amountPaise: d.amountPaise,
    categoryId: d.categoryId.toString(),
    isActive: d.isActive,
    isAutoDebit: d.isAutoDebit,
    startDate: d.startDate,
    intervalValue: d.intervalValue,
    intervalUnit: d.intervalUnit,
    endDate: d.endDate,
    lastPaidDate: d.lastPaidDate,
    skippedCycles: Array.isArray(d.skippedCycles) ? [...d.skippedCycles] : [],
    heldCycles: Array.isArray(d.heldCycles) ? [...d.heldCycles] : [],
    missedFrom: d.missedFrom ?? null,
    note: d.note,
    cardId: d.cardId ? d.cardId.toString() : null,
    groupId: d.groupId ? d.groupId.toString() : null,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

export type ListFixedOptions = { activeOnly?: boolean };

export async function listFixed(
  userId: string,
  opts: ListFixedOptions = {},
): Promise<PlainFixedExpense[]> {
  await connectDb();
  const filter: Record<string, unknown> = { userId };
  if (opts.activeOnly) filter.isActive = true;
  const docs = await FixedExpense.find(filter)
    .sort({ name: 1 })
    .lean<Lean[]>()
    .exec();
  return docs.map(toPlain);
}

/**
 * Every bill, read once per page render. Only for code that runs after due
 * auto-debits are recorded (settleDueAutoDebits); before that it would keep
 * the list from before those payments.
 */
export const listFixedShared = cache((userId: string) => listFixed(userId));

export async function getFixedById(
  userId: string,
  id: string,
): Promise<PlainFixedExpense | null> {
  await connectDb();
  const doc = await FixedExpense.findOne({ _id: id, userId }).lean<Lean | null>().exec();
  return doc ? toPlain(doc) : null;
}

export type NewFixedInput = Omit<
  PlainFixedExpense,
  "id" | "createdAt" | "updatedAt" | "lastPaidDate" | "skippedCycles" | "cardId" | "groupId"
> & {
  cardId?: string | null;
  groupId?: string | null;
  lastPaidDate?: Date | null;
  skippedCycles?: Date[];
};

export async function createFixed(
  userId: string,
  input: NewFixedInput,
): Promise<PlainFixedExpense> {
  await connectDb();
  const created = await FixedExpense.create({
    ...input,
    userId,
    lastPaidDate: input.lastPaidDate ?? null,
    skippedCycles: input.skippedCycles ?? [],
  });
  return toPlain(created.toObject<Lean>());
}

export type FixedPatch = Partial<Omit<NewFixedInput, "lastPaidDate">> & {
  lastPaidDate?: Date | null;
};

export async function updateFixed(
  userId: string,
  id: string,
  patch: FixedPatch,
): Promise<PlainFixedExpense | null> {
  await connectDb();
  const doc = await FixedExpense.findOneAndUpdate({ _id: id, userId }, patch, {
    returnDocument: "after",
    runValidators: true,
  })
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

export async function deleteFixed(
  userId: string,
  id: string,
): Promise<boolean> {
  await connectDb();
  const session = await FixedExpense.startSession();
  try {
    let deleted = false;
    await session.withTransaction(async () => {
      const res = await FixedExpense.deleteOne(
        { _id: id, userId },
        { session },
      ).exec();
      if (res.deletedCount === 1) {
        await ExpensePayment.deleteMany(
          { fixedExpenseId: id, userId },
          { session },
        ).exec();
        deleted = true;
      }
    });
    return deleted;
  } finally {
    await session.endSession();
  }
}

export async function setLastPaidDate(
  userId: string,
  id: string,
  date: Date | null,
): Promise<PlainFixedExpense | null> {
  await connectDb();
  const doc = await FixedExpense.findOneAndUpdate(
    { _id: id, userId },
    { lastPaidDate: date },
    { returnDocument: "after" },
  )
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

export async function addSkippedCycle(
  userId: string,
  id: string,
  cycleDate: Date,
): Promise<PlainFixedExpense | null> {
  await connectDb();
  const doc = await FixedExpense.findOneAndUpdate(
    { _id: id, userId },
    { $addToSet: { skippedCycles: cycleDate } },
    { returnDocument: "after" },
  )
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

/** Mark a cycle as held: auto-settle won't record a payment for it. */
export async function addHeldCycle(
  userId: string,
  id: string,
  cycleDate: Date,
): Promise<void> {
  await connectDb();
  await FixedExpense.updateOne(
    { _id: id, userId },
    { $addToSet: { heldCycles: cycleDate } },
  ).exec();
}

export async function removeSkippedCycle(
  userId: string,
  id: string,
  cycleDate: Date,
): Promise<PlainFixedExpense | null> {
  await connectDb();
  const doc = await FixedExpense.findOneAndUpdate(
    { _id: id, userId },
    { $pull: { skippedCycles: cycleDate } },
    { returnDocument: "after" },
  )
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}
