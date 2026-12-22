import "server-only";
import { cache } from "react";
import { IncomeEntry, type IncomeEntryDoc } from "@/db/models/IncomeEntry";
import { connectDb } from "@/db/client";
import { isObjectId } from "@/lib/action-result";

/** Whitelist persisted fields so no extra keys (`_id`, `userId`, …) leak in. */
function pickFields(input: Partial<NewIncomeInput>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (input.amountPaise !== undefined) out.amountPaise = input.amountPaise;
  if (input.effectiveDate !== undefined) out.effectiveDate = input.effectiveDate;
  if (input.note !== undefined) out.note = input.note;
  return out;
}

export type PlainIncomeEntry = {
  id: string;
  amountPaise: number;
  effectiveDate: Date;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type Lean = Omit<IncomeEntryDoc, "_id"> & { _id: { toString(): string } };

function toPlain(e: Lean): PlainIncomeEntry {
  return {
    id: e._id.toString(),
    amountPaise: e.amountPaise,
    effectiveDate: e.effectiveDate,
    note: e.note,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
  };
}

export async function listIncomeEntries(
  userId: string,
): Promise<PlainIncomeEntry[]> {
  await connectDb();
  const docs = await IncomeEntry.find({ userId })
    .sort({ effectiveDate: -1, createdAt: -1 })
    .lean<Lean[]>()
    .exec();
  return docs.map(toPlain);
}

export type NewIncomeInput = {
  amountPaise: number;
  effectiveDate: Date;
  note: string | null;
};

export async function createIncome(
  userId: string,
  input: NewIncomeInput,
): Promise<PlainIncomeEntry> {
  await connectDb();
  const created = await IncomeEntry.create({
    ...pickFields(input),
    userId: String(userId),
  });
  return toPlain(created.toObject() as unknown as Lean);
}

export type IncomePatch = Partial<NewIncomeInput>;

export async function updateIncome(
  userId: string,
  id: string,
  patch: IncomePatch,
): Promise<PlainIncomeEntry | null> {
  if (!isObjectId(id)) return null;
  await connectDb();
  const doc = await IncomeEntry.findOneAndUpdate(
    { _id: id, userId: String(userId) },
    { $set: pickFields(patch) },
    { returnDocument: "after", runValidators: true },
  )
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

export async function deleteIncome(
  userId: string,
  id: string,
): Promise<boolean> {
  if (!isObjectId(id)) return false;
  await connectDb();
  const res = await IncomeEntry.deleteOne({
    _id: id,
    userId: String(userId),
  }).exec();
  return res.deletedCount === 1;
}

export async function incomeForMonthEnd(
  userId: string,
  monthEnd: Date,
): Promise<PlainIncomeEntry | null> {
  await connectDb();
  const doc = await IncomeEntry.findOne({
    userId,
    effectiveDate: { $lte: monthEnd },
  })
    .sort({ effectiveDate: -1, createdAt: -1 })
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

/**
 * Every income entry needed to resolve the step-function income for any
 * month in [start, endExclusive): the entries inside the window plus the
 * latest one effective before it. Two indexed reads replace one
 * `incomeForMonthEnd` round-trip per month; resolve per month with
 * `incomeAsOf` (features/savings/lib/month-surplus.ts).
 *
 * Memoised per server request on the timestamps (Insights resolves income
 * for the same window from two sections).
 */
export function listIncomeForWindow(
  userId: string,
  start: Date,
  endExclusive: Date,
): Promise<PlainIncomeEntry[]> {
  return incomeForWindowCached(userId, start.getTime(), endExclusive.getTime());
}

const incomeForWindowCached = cache((userId: string, startMs: number, endMs: number) =>
  incomeForWindow(userId, new Date(startMs), new Date(endMs)),
);

async function incomeForWindow(
  userId: string,
  start: Date,
  endExclusive: Date,
): Promise<PlainIncomeEntry[]> {
  await connectDb();
  const [inWindow, before] = await Promise.all([
    IncomeEntry.find({
      userId,
      effectiveDate: { $gte: start, $lt: endExclusive },
    })
      .lean<Lean[]>()
      .exec(),
    IncomeEntry.findOne({ userId, effectiveDate: { $lt: start } })
      .sort({ effectiveDate: -1, createdAt: -1 })
      .lean<Lean | null>()
      .exec(),
  ]);
  const out = inWindow.map(toPlain);
  if (before) out.push(toPlain(before));
  return out;
}
