import "server-only";
import mongoose from "mongoose";
import { Card, type CardDoc } from "@/db/models/Card";
import { CardPayment, type CardPaymentDoc } from "@/db/models/CardPayment";
import { ExpensePayment } from "@/db/models/ExpensePayment";
import { FixedExpense } from "@/db/models/FixedExpense";
import { VariableExpense } from "@/db/models/VariableExpense";
import { connectDb } from "@/db/client";
import { runInTransaction } from "@/db/transaction";
import { movedClosingDate } from "@/features/cards/lib/statement";
import { isObjectId } from "@/lib/action-result";

export type PlainCard = {
  id: string;
  name: string;
  statementDay: number;
  dueDays: number;
  archived: boolean;
  createdAt: Date;
};

export type PlainCardPayment = {
  id: string;
  cardId: string;
  closesOn: Date;
  /** The bank's bill amount, when entered. */
  billedPaise: number | null;
  /** Null, with paidOn, while the bill isn't paid. */
  amountPaise: number | null;
  paidOn: Date | null;
};

/** One amount on a card: an expense, or a bill charged to it. */
export type CardCharge = { cardId: string; date: Date; amountPaise: number };

const oid = (id: string) => new mongoose.Types.ObjectId(id);

type LeanCard = Omit<CardDoc, "_id"> & { _id: { toString(): string } };
type LeanPayment = Omit<CardPaymentDoc, "_id" | "cardId"> & {
  _id: { toString(): string };
  cardId: { toString(): string };
};

const toCard = (d: LeanCard): PlainCard => ({
  id: d._id.toString(),
  name: d.name,
  statementDay: d.statementDay,
  dueDays: d.dueDays,
  archived: d.archived,
  createdAt: d.createdAt,
});

const toPayment = (d: LeanPayment): PlainCardPayment => ({
  id: d._id.toString(),
  cardId: d.cardId.toString(),
  closesOn: d.closesOn,
  billedPaise: d.billedPaise ?? null,
  amountPaise: d.amountPaise ?? null,
  paidOn: d.paidOn ?? null,
});

/** The user's cards, oldest first. Archived ones only when asked. */
export async function listCards(
  userId: string,
  opts: { includeArchived?: boolean } = {},
): Promise<PlainCard[]> {
  await connectDb();
  const filter: Record<string, unknown> = { userId: oid(userId) };
  if (!opts.includeArchived) filter.archived = false;
  const docs = await Card.find(filter).sort({ createdAt: 1 }).lean<LeanCard[]>().exec();
  return docs.map(toCard);
}

/** True when `cardId` is one of the user's cards still in use. */
export async function isActiveCard(userId: string, cardId: string): Promise<boolean> {
  if (!isObjectId(cardId)) return false;
  await connectDb();
  return Boolean(await Card.exists({ _id: oid(cardId), userId: oid(userId), archived: false }).exec());
}

/** True when `cardId` is one of the user's cards, removed ones included. */
export async function isOwnCard(userId: string, cardId: string): Promise<boolean> {
  if (!isObjectId(cardId)) return false;
  await connectDb();
  return Boolean(await Card.exists({ _id: oid(cardId), userId: oid(userId) }).exec());
}

export type CardInput = { name: string; statementDay: number; dueDays: number };

export async function createCard(userId: string, input: CardInput): Promise<PlainCard> {
  await connectDb();
  const doc = await Card.create({ ...input, userId: oid(userId), archived: false });
  return toCard(doc.toObject() as unknown as LeanCard);
}

/**
 * Change a card. When its statement day moves, the bill amounts and "paid" marks move with
 * it in the same transaction, so a bill already paid doesn't come back.
 */
export async function updateCard(
  userId: string,
  id: string,
  patch: Partial<CardInput> & { archived?: boolean },
): Promise<PlainCard | null> {
  if (!isObjectId(id)) return null;
  const key = { _id: oid(id), userId: oid(userId) };
  return runInTransaction(async (session) => {
    const before = await Card.findOneAndUpdate(key, { $set: patch }, {
      returnDocument: "before",
      runValidators: true,
      session,
    })
      .lean<LeanCard | null>()
      .exec();
    if (!before) return null;
    const day = patch.statementDay;
    if (day !== undefined && day !== before.statementDay) {
      const marks = await CardPayment.find({ userId: key.userId, cardId: key._id })
        .session(session)
        .lean<LeanPayment[]>()
        .exec();
      for (const m of marks) {
        const closesOn = movedClosingDate(m.closesOn, before.statementDay, day);
        await CardPayment.updateOne({ _id: oid(m._id.toString()) }, { $set: { closesOn } }, { session }).exec();
      }
    }
    return toCard({ ...before, ...patch });
  });
}

/** Bill amounts and paid marks for the user's cards, closing on or after `since`. */
export async function listCardPayments(userId: string, since: Date): Promise<PlainCardPayment[]> {
  await connectDb();
  const docs = await CardPayment.find({ userId: oid(userId), closesOn: { $gte: since } })
    .lean<LeanPayment[]>()
    .exec();
  return docs.map(toPayment);
}

/** Mark a statement paid; marking it again replaces the amount and date. */
export async function markStatementPaid(
  userId: string,
  cardId: string,
  closesOn: Date,
  value: { amountPaise: number; paidOn: Date },
): Promise<PlainCardPayment> {
  await connectDb();
  const doc = await CardPayment.findOneAndUpdate(
    { userId: oid(userId), cardId: oid(cardId), closesOn },
    { $set: value },
    { upsert: true, returnDocument: "after", runValidators: true },
  )
    .lean<LeanPayment>()
    .exec();
  return toPayment(doc!);
}

export async function unmarkStatementPaid(
  userId: string,
  cardId: string,
  closesOn: Date,
): Promise<boolean> {
  if (!isObjectId(cardId)) return false;
  await connectDb();
  const key = { userId: oid(userId), cardId: oid(cardId), closesOn, paidOn: { $ne: null } };
  // Keep the row when it also holds the bill amount.
  const kept = await CardPayment.updateOne(
    { ...key, billedPaise: { $ne: null } },
    { $set: { amountPaise: null, paidOn: null } },
  ).exec();
  if (kept.matchedCount === 1) return true;
  const res = await CardPayment.deleteOne({ ...key, billedPaise: null }).exec();
  return res.deletedCount === 1;
}

/** Set the bank's bill amount for a statement; null clears it. Payment is untouched. */
export async function setBillAmount(
  userId: string,
  cardId: string,
  closesOn: Date,
  billedPaise: number | null,
): Promise<void> {
  await connectDb();
  const key = { userId: oid(userId), cardId: oid(cardId), closesOn };
  if (billedPaise === null) {
    await CardPayment.updateOne(key, { $set: { billedPaise: null } }).exec();
    await CardPayment.deleteOne({ ...key, billedPaise: null, paidOn: null }).exec();
    return;
  }
  await CardPayment.updateOne(key, { $set: { billedPaise } }, { upsert: true, runValidators: true }).exec();
}

/**
 * Everything charged to the user's cards from `since` on: expenses paid
 * with a card, and payments of bills charged to one. A bill counts on the
 * day it fell due (its cycle start), which is when the card was charged,
 * not the day it was marked paid. It counts on the card the payment was
 * recorded with; payments recorded without one follow the bill's card.
 */
export async function listCardCharges(userId: string, since: Date): Promise<CardCharge[]> {
  await connectDb();
  const uid = oid(userId);
  const [spends, bills] = await Promise.all([
    VariableExpense.find({ userId: uid, cardId: { $ne: null }, date: { $gte: since } })
      .select({ cardId: 1, date: 1, amountPaise: 1 })
      .lean<{ cardId: { toString(): string }; date: Date; amountPaise: number }[]>()
      .exec(),
    FixedExpense.find({ userId: uid, cardId: { $ne: null } })
      .select({ cardId: 1 })
      .lean<{ _id: { toString(): string }; cardId: { toString(): string } }[]>()
      .exec(),
  ]);
  const out: CardCharge[] = spends.map((s) => ({
    cardId: s.cardId.toString(),
    date: s.date,
    amountPaise: s.amountPaise,
  }));
  const cardOf = new Map(bills.map((b) => [b._id.toString(), b.cardId.toString()]));
  const payments = await ExpensePayment.find({
    userId: uid,
    $and: [
      { $or: [{ cardId: { $ne: null } }, { fixedExpenseId: { $in: bills.map((b) => oid(b._id.toString())) } }] },
      { $or: [{ cycleStart: { $gte: since } }, { cycleStart: null, paidDate: { $gte: since } }] },
    ],
  })
    .select({ fixedExpenseId: 1, cardId: 1, cycleStart: 1, paidDate: 1, amountPaise: 1 })
    .lean<
      {
        fixedExpenseId: { toString(): string };
        cardId?: { toString(): string } | null;
        cycleStart: Date | null;
        paidDate: Date;
        amountPaise: number;
      }[]
    >()
    .exec();
  for (const p of payments) {
    const cardId = p.cardId?.toString() ?? cardOf.get(p.fixedExpenseId.toString());
    if (cardId) out.push({ cardId, date: p.cycleStart ?? p.paidDate, amountPaise: p.amountPaise });
  }
  return out;
}
