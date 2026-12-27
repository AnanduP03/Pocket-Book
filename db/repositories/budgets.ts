import "server-only";
import { cache } from "react";
import mongoose from "mongoose";
import { Budget, type BudgetDoc, type BudgetPeriod } from "@/db/models/Budget";
import { connectDb } from "@/db/client";

export type PlainBudget = {
  id: string;
  categoryId: string;
  effectiveFrom: Date;
  amountPaise: number;
  period: BudgetPeriod;
  rollover: boolean;
};

type Lean = Omit<BudgetDoc, "_id" | "categoryId"> & {
  _id: { toString(): string };
  categoryId: { toString(): string };
};

const oid = (id: string) => new mongoose.Types.ObjectId(id);

function toPlain(d: Lean): PlainBudget {
  return {
    id: d._id.toString(),
    categoryId: d.categoryId.toString(),
    effectiveFrom: d.effectiveFrom,
    amountPaise: d.amountPaise,
    period: d.period,
    rollover: d.rollover,
  };
}

/** Every budget row for the user, oldest first (small: a few per category).
 *  Read once per page render. */
export const listBudgets = cache(async (userId: string): Promise<PlainBudget[]> => {
  await connectDb();
  const docs = await Budget.find({ userId: oid(userId) })
    .sort({ effectiveFrom: 1 })
    .lean<Lean[]>()
    .exec();
  return docs.map(toPlain);
});

/**
 * Set a category's budget from `monthStart` on. Earlier months are never
 * touched; a second change in the same month replaces that month's row.
 */
export async function setBudgetFrom(
  userId: string,
  categoryId: string,
  monthStart: Date,
  value: { amountPaise: number; period: BudgetPeriod; rollover: boolean },
): Promise<PlainBudget> {
  await connectDb();
  const doc = await Budget.findOneAndUpdate(
    { userId: oid(userId), categoryId: oid(categoryId), effectiveFrom: monthStart },
    { $set: value },
    { upsert: true, new: true, runValidators: true },
  )
    .lean<Lean>()
    .exec();
  return toPlain(doc!);
}
