import "server-only";
import { cache } from "react";
import mongoose from "mongoose";
import { ExpensePayment } from "@/db/models/ExpensePayment";
import { FixedExpense } from "@/db/models/FixedExpense";
import { Group, type GroupDoc } from "@/db/models/Group";
import { VariableExpense } from "@/db/models/VariableExpense";
import { connectDb } from "@/db/client";
import { runInTransaction } from "@/db/transaction";
import { isObjectId } from "@/lib/action-result";

export type PlainGroup = {
  id: string;
  name: string;
  startDate: Date | null;
  endDate: Date | null;
  plannedPaise: number | null;
  countsInBudgets: boolean;
  finished: boolean;
  createdAt: Date;
};

export type GroupInput = Pick<
  PlainGroup,
  "name" | "startDate" | "endDate" | "plannedPaise" | "countsInBudgets"
>;

type Lean = Omit<GroupDoc, "_id"> & { _id: { toString(): string } };

const oid = (id: string) => new mongoose.Types.ObjectId(id);

const toPlain = (d: Lean): PlainGroup => ({
  id: d._id.toString(),
  name: d.name,
  startDate: d.startDate ?? null,
  endDate: d.endDate ?? null,
  plannedPaise: d.plannedPaise ?? null,
  countsInBudgets: d.countsInBudgets !== false,
  finished: d.finished === true,
  createdAt: d.createdAt,
});

/** The user's groups, newest first, finished ones included. Memoised per
 *  request: the shell, budgets and the page itself all read them. */
export const listGroups = cache(async (userId: string): Promise<PlainGroup[]> => {
  await connectDb();
  const docs = await Group.find({ userId: oid(userId) }).sort({ createdAt: -1 }).lean<Lean[]>().exec();
  return docs.map(toPlain);
});

/** Groups whose spending is kept out of category budgets. */
export async function groupIdsOutsideBudgets(userId: string): Promise<string[]> {
  return (await listGroups(userId)).filter((g) => !g.countsInBudgets).map((g) => g.id);
}

export async function isOwnGroup(userId: string, id: unknown): Promise<boolean> {
  if (!isObjectId(id)) return false;
  await connectDb();
  return Boolean(await Group.exists({ _id: oid(id), userId: oid(userId) }).exec());
}

/**
 * `groupId` when it's one of the user's groups, else null. A group deleted
 * since (an offline log, an Undo) must not cost the user the expense.
 */
export async function ownGroupOrNull(
  userId: string,
  groupId: string | null | undefined,
): Promise<string | null> {
  return groupId && (await isOwnGroup(userId, groupId)) ? groupId : null;
}

export async function createGroup(userId: string, input: GroupInput): Promise<PlainGroup> {
  await connectDb();
  const doc = await Group.create({ ...input, userId: oid(userId), finished: false });
  return toPlain(doc.toObject() as unknown as Lean);
}

export async function updateGroup(
  userId: string,
  id: string,
  patch: Partial<GroupInput & { finished: boolean }>,
): Promise<PlainGroup | null> {
  if (!isObjectId(id)) return null;
  await connectDb();
  const doc = await Group.findOneAndUpdate(
    { _id: oid(id), userId: oid(userId) },
    { $set: patch },
    { returnDocument: "after", runValidators: true },
  )
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

/** Delete a group. Everything in it stays, just without a group. */
export async function deleteGroup(userId: string, id: string): Promise<boolean> {
  if (!isObjectId(id)) return false;
  const uid = oid(userId);
  const groupId = oid(id);
  return runInTransaction(async (session) => {
    const res = await Group.deleteOne({ _id: groupId, userId: uid }, { session }).exec();
    if (res.deletedCount !== 1) return false;
    const where = { userId: uid, groupId };
    const clear = { $set: { groupId: null } };
    await VariableExpense.updateMany(where, clear, { session }).exec();
    await FixedExpense.updateMany(where, clear, { session }).exec();
    await ExpensePayment.updateMany(where, clear, { session }).exec();
    return true;
  });
}

/** One amount in a group: an expense, or a payment of a bill in it. */
export type GroupEntry = {
  id: string;
  kind: "expense" | "bill";
  date: Date;
  amountPaise: number;
  categoryId: string;
  /** The expense's note, or the bill's name. */
  title: string | null;
  cardId: string | null;
  /** An expense's other fields, so it can be edited here; null for a bill. */
  expense: { currency: string; tags: string[]; linked: boolean } | null;
};

type Ref = { toString(): string };

/** Everything in one group (or, without an id, in any group), newest first. */
export async function listGroupEntries(
  userId: string,
  groupId?: string,
): Promise<(GroupEntry & { groupId: string })[]> {
  await connectDb();
  const where = { userId: oid(userId), groupId: groupId ? oid(groupId) : { $ne: null } };
  const [spends, payments] = await Promise.all([
    VariableExpense.find(where)
      .select({ date: 1, amountPaise: 1, categoryId: 1, note: 1, cardId: 1, groupId: 1, currency: 1, tags: 1, clientId: 1 })
      .lean<{ _id: Ref; date: Date; amountPaise: number; categoryId: Ref; note: string | null; cardId?: Ref | null; groupId: Ref; currency: string; tags?: string[]; clientId?: string }[]>()
      .exec(),
    ExpensePayment.find(where)
      .select({ fixedExpenseId: 1, paidDate: 1, cycleStart: 1, amountPaise: 1, cardId: 1, groupId: 1 })
      .lean<{ _id: Ref; fixedExpenseId: Ref; paidDate: Date; cycleStart: Date | null; amountPaise: number; cardId?: Ref | null; groupId: Ref }[]>()
      .exec(),
  ]);
  const bills = payments.length
    ? await FixedExpense.find({ userId: oid(userId), _id: { $in: payments.map((p) => oid(p.fixedExpenseId.toString())) } })
        .select({ name: 1, categoryId: 1 })
        .lean<{ _id: Ref; name: string; categoryId: Ref }[]>()
        .exec()
    : [];
  const billById = new Map(bills.map((b) => [b._id.toString(), b]));
  const out: (GroupEntry & { groupId: string })[] = spends.map((s) => ({
    id: s._id.toString(),
    kind: "expense",
    date: s.date,
    amountPaise: s.amountPaise,
    categoryId: s.categoryId.toString(),
    title: s.note ?? null,
    cardId: s.cardId ? s.cardId.toString() : null,
    expense: { currency: s.currency, tags: [...(s.tags ?? [])], linked: s.clientId?.startsWith("rcv:") ?? false },
    groupId: s.groupId.toString(),
  }));
  for (const p of payments) {
    const bill = billById.get(p.fixedExpenseId.toString());
    if (!bill) continue;
    out.push({
      id: p._id.toString(),
      kind: "bill",
      // The day it counts on everywhere else: its cycle, or later if paid late.
      date: p.cycleStart && p.cycleStart > p.paidDate ? p.cycleStart : p.paidDate,
      amountPaise: p.amountPaise,
      categoryId: bill.categoryId.toString(),
      title: bill.name,
      cardId: p.cardId ? p.cardId.toString() : null,
      expense: null,
      groupId: p.groupId.toString(),
    });
  }
  return out.sort((a, b) => b.date.getTime() - a.date.getTime() || b.id.localeCompare(a.id));
}
