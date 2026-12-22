import "server-only";
import { cache } from "react";
import { Types } from "mongoose";
import { IncomeEntry, type IncomeEntryDoc } from "@/db/models/IncomeEntry";
import {
  IncomeSource,
  type IncomeAmountStep,
  type IncomeSourceDoc,
  type PaidFor,
  type PaydayKind,
  type WeekendShift,
} from "@/db/models/IncomeSource";
import { IncomeReceipt, type IncomeReceiptDoc, type OneOffKind } from "@/db/models/IncomeReceipt";
import { Settings } from "@/db/models/Settings";
import { connectDb } from "@/db/client";
import { getSettings } from "@/db/repositories/settings";
import { isObjectId } from "@/lib/action-result";
import { todayInTimeZone } from "@/lib/format/date";
import {
  legacyEntriesToSteps,
  periodOf,
  type IncomeLedger,
  type Period,
} from "@/features/income/lib/ledger";

/* ───────────────────────── Plain shapes ───────────────────────── */

export type PlainIncomeSource = {
  id: string;
  name: string;
  amounts: IncomeAmountStep[];
  paydayKind: PaydayKind;
  paydayDay: number | null;
  weekendShift: WeekendShift;
  paidFor: PaidFor;
  endPeriod: Period | null;
  note: string | null;
  legacy: boolean;
  createdAt: Date;
};

export type PlainIncomeReceipt = {
  id: string;
  sourceId: string | null;
  kind: OneOffKind | null;
  period: Period;
  status: "received" | "skipped";
  amountPaise: number;
  receivedDate: Date | null;
  note: string | null;
  createdAt: Date;
};

type Lean<T> = Omit<T, "_id"> & { _id: { toString(): string } };

function sourceToPlain(d: Lean<IncomeSourceDoc>): PlainIncomeSource {
  return {
    id: d._id.toString(),
    name: d.name,
    amounts: [...d.amounts]
      .map((a) => ({ fromPeriod: a.fromPeriod, amountPaise: a.amountPaise }))
      .sort((a, b) => (a.fromPeriod < b.fromPeriod ? -1 : 1)),
    paydayKind: d.paydayKind,
    paydayDay: d.paydayKind === "last_working_day" ? null : (d.paydayDay ?? 1),
    weekendShift: d.paydayKind === "day" ? (d.weekendShift ?? "none") : "none",
    paidFor: d.paidFor,
    endPeriod: d.endPeriod ?? null,
    note: d.note ?? null,
    legacy: d.legacy === true,
    createdAt: d.createdAt,
  };
}

function receiptToPlain(d: Lean<IncomeReceiptDoc>): PlainIncomeReceipt {
  return {
    id: d._id.toString(),
    sourceId: d.sourceId ? d.sourceId.toString() : null,
    kind: d.kind ?? null,
    period: d.period,
    status: d.status,
    amountPaise: d.amountPaise,
    receivedDate: d.receivedDate ?? null,
    note: d.note ?? null,
    createdAt: d.createdAt,
  };
}

/* ───────────────────────── Legacy entries ───────────────────────── */

export type PlainIncomeEntry = {
  id: string;
  amountPaise: number;
  effectiveDate: Date;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** The old single-figure entries. Read-only: kept for export and rollback. */
export async function listLegacyIncomeEntries(userId: string): Promise<PlainIncomeEntry[]> {
  await connectDb();
  const docs = await IncomeEntry.find({ userId })
    .sort({ effectiveDate: -1, createdAt: -1 })
    .lean<Lean<IncomeEntryDoc>[]>()
    .exec();
  return docs.map((e) => ({
    id: e._id.toString(),
    amountPaise: e.amountPaise,
    effectiveDate: e.effectiveDate,
    note: e.note,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
  }));
}

/**
 * One-time, per user: copy the old entries into a single "Salary" source
 * whose amount steps give every month the same figure as before. The old
 * entries are left untouched. The source reuses the earliest entry's _id,
 * so two requests racing here cannot create it twice (duplicate _id).
 * Memoised per request.
 */
export const ensureIncomeMigrated = cache(async (userId: string): Promise<void> => {
  const settings = await getSettings(userId);
  if (settings.incomeMigrated) return;
  await connectDb();
  const entries = await IncomeEntry.find({ userId })
    .sort({ effectiveDate: 1, createdAt: 1 })
    .lean<Lean<IncomeEntryDoc>[]>()
    .exec();
  if (entries.length > 0) {
    const steps = legacyEntriesToSteps(entries);
    const latestNote = [...entries].reverse().find((e) => e.note)?.note ?? null;
    try {
      await IncomeSource.create({
        _id: new Types.ObjectId(entries[0]!._id.toString()),
        userId,
        name: "Salary",
        amounts: steps,
        paydayKind: "last_working_day",
        paydayDay: null,
        paidFor: "same",
        endPeriod: null,
        note: latestNote,
        legacy: true,
      });
    } catch (err) {
      if (!(err && typeof err === "object" && "code" in err && err.code === 11000)) throw err;
    }
  }
  await Settings.updateOne({ userId }, { $set: { incomeMigrated: true } }).exec();
});

/* ───────────────────────── Sources ───────────────────────── */

export async function listIncomeSources(userId: string): Promise<PlainIncomeSource[]> {
  await ensureIncomeMigrated(userId);
  await connectDb();
  const docs = await IncomeSource.find({ userId })
    .sort({ createdAt: 1 })
    .lean<Lean<IncomeSourceDoc>[]>()
    .exec();
  return docs.map(sourceToPlain);
}

export async function getIncomeSource(userId: string, id: string): Promise<PlainIncomeSource | null> {
  if (!isObjectId(id)) return null;
  await connectDb();
  const d = await IncomeSource.findOne({ _id: id, userId }).lean<Lean<IncomeSourceDoc> | null>().exec();
  return d ? sourceToPlain(d) : null;
}

export type NewIncomeSource = {
  name: string;
  amountPaise: number;
  fromPeriod: Period;
  paydayKind: PaydayKind;
  paydayDay: number | null;
  weekendShift: WeekendShift;
  paidFor: PaidFor;
  note: string | null;
};

export async function createIncomeSource(userId: string, input: NewIncomeSource): Promise<PlainIncomeSource> {
  await ensureIncomeMigrated(userId);
  await connectDb();
  const created = await IncomeSource.create({
    userId,
    name: input.name,
    amounts: [{ fromPeriod: input.fromPeriod, amountPaise: input.amountPaise }],
    paydayKind: input.paydayKind,
    paydayDay: input.paydayKind === "last_working_day" ? null : input.paydayDay,
    weekendShift: input.paydayKind === "day" ? input.weekendShift : "none",
    paidFor: input.paidFor,
    endPeriod: null,
    note: input.note,
  });
  return sourceToPlain(created.toObject() as unknown as Lean<IncomeSourceDoc>);
}

export type IncomeSourceDetails = Pick<NewIncomeSource, "name" | "paydayKind" | "paydayDay" | "weekendShift" | "paidFor" | "note">;

/** Name, payday and note. Amounts change only through setAmountFrom. */
export async function updateIncomeSourceDetails(
  userId: string,
  id: string,
  input: IncomeSourceDetails,
): Promise<PlainIncomeSource | null> {
  if (!isObjectId(id)) return null;
  await connectDb();
  const d = await IncomeSource.findOneAndUpdate(
    { _id: id, userId },
    {
      $set: {
        name: input.name,
        paydayKind: input.paydayKind,
        paydayDay: input.paydayKind === "last_working_day" ? null : input.paydayDay,
        weekendShift: input.paydayKind === "day" ? input.weekendShift : "none",
        paidFor: input.paidFor,
        note: input.note,
      },
    },
    { returnDocument: "after", runValidators: true },
  )
    .lean<Lean<IncomeSourceDoc> | null>()
    .exec();
  return d ? sourceToPlain(d) : null;
}

/** Replace the whole amount history (validated by the caller). */
export async function setIncomeAmounts(
  userId: string,
  id: string,
  amounts: IncomeAmountStep[],
): Promise<PlainIncomeSource | null> {
  if (!isObjectId(id) || amounts.length === 0) return null;
  await connectDb();
  const d = await IncomeSource.findOneAndUpdate(
    { _id: id, userId },
    { $set: { amounts } },
    { returnDocument: "after", runValidators: true },
  )
    .lean<Lean<IncomeSourceDoc> | null>()
    .exec();
  return d ? sourceToPlain(d) : null;
}

export async function setIncomeEnd(
  userId: string,
  id: string,
  endPeriod: Period | null,
): Promise<PlainIncomeSource | null> {
  if (!isObjectId(id)) return null;
  await connectDb();
  const d = await IncomeSource.findOneAndUpdate(
    { _id: id, userId },
    { $set: { endPeriod } },
    { returnDocument: "after", runValidators: true },
  )
    .lean<Lean<IncomeSourceDoc> | null>()
    .exec();
  return d ? sourceToPlain(d) : null;
}

/** Deletes the source and every payment recorded against it. */
export async function deleteIncomeSource(userId: string, id: string): Promise<boolean> {
  if (!isObjectId(id)) return false;
  await connectDb();
  const session = await IncomeSource.startSession();
  let deleted = false;
  try {
    await session.withTransaction(async () => {
      const res = await IncomeSource.deleteOne({ _id: id, userId }, { session }).exec();
      deleted = res.deletedCount === 1;
      if (deleted) await IncomeReceipt.deleteMany({ userId, sourceId: id }, { session }).exec();
    });
  } finally {
    await session.endSession();
  }
  return deleted;
}

/* ───────────────────────── Receipts ───────────────────────── */

/** Receipts counted toward months in [fromPeriod, toPeriod]. */
export async function listIncomeReceipts(
  userId: string,
  fromPeriod: Period,
  toPeriod: Period,
): Promise<PlainIncomeReceipt[]> {
  await connectDb();
  const docs = await IncomeReceipt.find({ userId, period: { $gte: fromPeriod, $lte: toPeriod } })
    .sort({ period: -1, receivedDate: -1, createdAt: -1 })
    .lean<Lean<IncomeReceiptDoc>[]>()
    .exec();
  return docs.map(receiptToPlain);
}

export async function listReceiptsForSource(userId: string, sourceId: string): Promise<PlainIncomeReceipt[]> {
  if (!isObjectId(sourceId)) return [];
  await connectDb();
  const docs = await IncomeReceipt.find({ userId, sourceId })
    .sort({ period: -1 })
    .lean<Lean<IncomeReceiptDoc>[]>()
    .exec();
  return docs.map(receiptToPlain);
}

/** Record (or correct) what a source paid for one month. One per source and month. */
export async function upsertSourceReceipt(
  userId: string,
  sourceId: string,
  period: Period,
  input: { status: "received" | "skipped"; amountPaise: number; receivedDate: Date | null; note: string | null },
): Promise<PlainIncomeReceipt> {
  await connectDb();
  const d = await IncomeReceipt.findOneAndUpdate(
    { userId, sourceId, period },
    {
      $set: {
        status: input.status,
        amountPaise: input.status === "skipped" ? 0 : input.amountPaise,
        receivedDate: input.status === "skipped" ? null : input.receivedDate,
        note: input.note,
        kind: null,
      },
      $setOnInsert: { userId, sourceId, period },
    },
    { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true },
  )
    .lean<Lean<IncomeReceiptDoc>>()
    .exec();
  return receiptToPlain(d!);
}

export type NewOneOff = {
  kind: OneOffKind;
  amountPaise: number;
  receivedDate: Date;
  note: string | null;
  requestId: string | null;
};

export async function createOneOff(userId: string, input: NewOneOff): Promise<PlainIncomeReceipt> {
  await connectDb();
  if (input.requestId) {
    const prior = await IncomeReceipt.findOne({ userId, requestId: input.requestId })
      .lean<Lean<IncomeReceiptDoc> | null>()
      .exec();
    if (prior) return receiptToPlain(prior);
  }
  const created = await IncomeReceipt.create({
    userId,
    sourceId: null,
    kind: input.kind,
    period: periodOf(input.receivedDate),
    status: "received",
    amountPaise: input.amountPaise,
    receivedDate: input.receivedDate,
    note: input.note,
    requestId: input.requestId,
  });
  return receiptToPlain(created.toObject() as unknown as Lean<IncomeReceiptDoc>);
}

export async function updateOneOff(
  userId: string,
  id: string,
  input: Omit<NewOneOff, "requestId">,
): Promise<PlainIncomeReceipt | null> {
  if (!isObjectId(id)) return null;
  await connectDb();
  const d = await IncomeReceipt.findOneAndUpdate(
    { _id: id, userId, sourceId: null, kind: { $ne: "repayment" } },
    {
      $set: {
        kind: input.kind,
        amountPaise: input.amountPaise,
        receivedDate: input.receivedDate,
        period: periodOf(input.receivedDate),
        note: input.note,
      },
    },
    { returnDocument: "after", runValidators: true },
  )
    .lean<Lean<IncomeReceiptDoc> | null>()
    .exec();
  return d ? receiptToPlain(d) : null;
}

export async function deleteIncomeReceipt(userId: string, id: string): Promise<boolean> {
  if (!isObjectId(id)) return false;
  await connectDb();
  // "Money back" is owned by its Owed-to-you item; remove it from there.
  const res = await IncomeReceipt.deleteOne({ _id: id, userId, kind: { $ne: "repayment" } }).exec();
  return res.deletedCount === 1;
}

export async function hasAnyIncome(userId: string): Promise<boolean> {
  await ensureIncomeMigrated(userId);
  await connectDb();
  const [s, r] = await Promise.all([
    IncomeSource.exists({ userId }).exec(),
    IncomeReceipt.exists({ userId }).exec(),
  ]);
  return Boolean(s || r);
}

/* ───────────────────────── Ledger ───────────────────────── */

/**
 * Everything needed to resolve free-cash income for months in
 * [start, endExclusive): all sources (a handful) and the receipts in the
 * window, plus the user's current month and counting preference.
 * Resolve per month with incomeForMonth / monthIncome
 * (features/income/lib/ledger.ts). Memoised per server request.
 */
export function loadIncomeLedger(userId: string, start: Date, endExclusive: Date): Promise<IncomeLedger> {
  return ledgerCached(userId, start.getTime(), endExclusive.getTime());
}

const ledgerCached = cache(async (userId: string, startMs: number, endMs: number): Promise<IncomeLedger> => {
  const [sources, settings] = await Promise.all([listIncomeSources(userId), getSettings(userId)]);
  const receipts = await listIncomeReceipts(
    userId,
    periodOf(new Date(startMs)),
    periodOf(new Date(endMs - 1)),
  );
  return {
    sources,
    receipts,
    currentPeriod: periodOf(todayInTimeZone(settings.timeZone)),
    countExpected: settings.countExpectedIncome,
  };
});
