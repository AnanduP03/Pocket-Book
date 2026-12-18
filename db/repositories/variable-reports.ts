import "server-only";
import mongoose from "mongoose";
import { VariableExpense } from "@/db/models/VariableExpense";
import { connectDb } from "@/db/client";

/**
 * Read-only report aggregations over variable expenses used by the
 * month-end wrap-up and year-in-review (replacing `listVariable` loops with
 * `limit: 50_000`). Kept separate from db/repositories/variable.ts, which
 * is owned by the variable feature; these can be folded into it later.
 * Ranges are half-open: [start, endExclusive).
 */

export type VariableDayCategoryTotal = {
  /** YYYY-MM-DD (UTC calendar day — dates are stored UTC-midnight). */
  date: string;
  categoryId: string;
  totalPaise: number;
  /** Largest single expense in this (day, category). */
  maxSinglePaise: number;
  count: number;
};

export async function variableDayCategoryTotals(
  userId: string,
  start: Date,
  endExclusive: Date,
): Promise<VariableDayCategoryTotal[]> {
  await connectDb();
  const rows = await VariableExpense.aggregate<{
    _id: { d: string; c: { toString(): string } };
    total: number;
    max: number;
    count: number;
  }>([
    {
      $match: {
        userId: new mongoose.Types.ObjectId(userId),
        date: { $gte: start, $lt: endExclusive },
      },
    },
    {
      $group: {
        _id: {
          d: { $dateToString: { format: "%Y-%m-%d", date: "$date", timezone: "UTC" } },
          c: "$categoryId",
        },
        total: { $sum: "$amountPaise" },
        max: { $max: "$amountPaise" },
        count: { $sum: 1 },
      },
    },
  ]).exec();
  return rows.map((r) => ({
    date: r._id.d,
    categoryId: r._id.c.toString(),
    totalPaise: r.total,
    maxSinglePaise: r.max,
    count: r.count,
  }));
}

export type LargestVariable = {
  date: Date;
  amountPaise: number;
  note: string | null;
  categoryId: string;
};

/** The single largest variable expense in the window, or null. */
export async function largestVariableInRange(
  userId: string,
  start: Date,
  endExclusive: Date,
): Promise<LargestVariable | null> {
  await connectDb();
  const doc = await VariableExpense.findOne({
    userId: new mongoose.Types.ObjectId(userId),
    date: { $gte: start, $lt: endExclusive },
  })
    .sort({ amountPaise: -1, date: 1 })
    .select({ date: 1, amountPaise: 1, note: 1, categoryId: 1 })
    .lean<{
      date: Date;
      amountPaise: number;
      note?: string | null;
      categoryId: { toString(): string };
    } | null>()
    .exec();
  return doc
    ? {
        date: doc.date,
        amountPaise: doc.amountPaise,
        note: doc.note ?? null,
        categoryId: doc.categoryId.toString(),
      }
    : null;
}
