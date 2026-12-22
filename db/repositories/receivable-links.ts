import "server-only";
import { Category } from "@/db/models/Category";
import { IncomeReceipt } from "@/db/models/IncomeReceipt";
import { Receivable, type ReceivableDoc } from "@/db/models/Receivable";
import { Recovery, type RecoveryDoc } from "@/db/models/Recovery";
import { VariableExpense } from "@/db/models/VariableExpense";
import { connectDb } from "@/db/client";
import { isObjectId } from "@/lib/action-result";
import { leastUsedColor } from "@/features/categories/lib/overview";
import { PALETTE_HEXES } from "@/lib/theme/palette";
import { periodOf } from "@/features/income/lib/ledger";

/**
 * How an "Owed to you" item reaches free cash, when its countsInFreeCash
 * flag is on:
 *  - the money going out is a spending entry in a "Lent" category, dated
 *    the day it left (VariableExpense.clientId "rcv:<receivableId>");
 *  - each repayment that didn't go straight to savings is "Money back"
 *    income in the month it returned (IncomeReceipt.requestId
 *    "rec:<receivableId>:<recoveryId>").
 * Real records rather than a separate term in the free-cash formula, so
 * Home, Insights, Reports and month close all agree and the user can see
 * them in Spending and Income.
 *
 * syncReceivableFreeCash makes those records match the item and its
 * repayments. Idempotent: call it after any change; with the flag off (or
 * the item deleted) it removes them.
 */

const LENT_CATEGORY_NAME = "Lent";

function lentClientId(receivableId: string): string {
  return `rcv:${receivableId}`;
}

function repaymentPrefix(receivableId: string): string {
  return `rec:${receivableId}:`;
}

async function ensureLentCategory(userId: string): Promise<string> {
  const existing = await Category.findOne({ userId, type: "Variable", name: LENT_CATEGORY_NAME })
    .select({ _id: 1 })
    .lean<{ _id: { toString(): string } } | null>()
    .exec();
  if (existing) return existing._id.toString();
  const used = await Category.find({ userId }).select({ color: 1 }).lean<{ color: string }[]>().exec();
  try {
    const created = await Category.create({
      userId,
      name: LENT_CATEGORY_NAME,
      type: "Variable",
      icon: "HandCoins",
      color: leastUsedColor(PALETTE_HEXES, used.map((c) => c.color)),
    });
    return created._id.toString();
  } catch (err) {
    // A concurrent request created it (unique userId+name+type).
    if (err && typeof err === "object" && "code" in err && err.code === 11000) {
      const again = await Category.findOne({ userId, type: "Variable", name: LENT_CATEGORY_NAME })
        .select({ _id: 1 })
        .lean<{ _id: { toString(): string } }>()
        .exec();
      if (again) return again._id.toString();
    }
    throw err;
  }
}

export async function syncReceivableFreeCash(userId: string, receivableId: string): Promise<void> {
  if (!isObjectId(receivableId)) return;
  await connectDb();
  const r = await Receivable.findOne({ _id: receivableId, userId }).lean<ReceivableDoc | null>().exec();
  const clientId = lentClientId(receivableId);
  const prefix = repaymentPrefix(receivableId);
  const prefixRe = new RegExp(`^${prefix}`);

  if (!r || r.countsInFreeCash !== true) {
    await VariableExpense.deleteOne({ userId, clientId }).exec();
    await IncomeReceipt.deleteMany({ userId, requestId: prefixRe }).exec();
    return;
  }

  const categoryId = await ensureLentCategory(userId);
  await VariableExpense.updateOne(
    { userId, clientId },
    {
      $set: {
        date: r.dateOut,
        amountPaise: r.principalPaise,
        currency: r.currency,
        note: `Lent to ${r.counterparty}`.slice(0, 280),
      },
      $setOnInsert: { userId, clientId, categoryId, tags: [] },
    },
    { upsert: true, runValidators: true },
  ).exec();

  const recoveries = await Recovery.find({ userId, receivableId })
    .lean<RecoveryDoc[]>()
    .exec();
  const keep = new Set<string>();
  for (const rec of recoveries) {
    // Money that went straight to savings never reached your pocket.
    if (rec.toSavings) continue;
    const requestId = `${prefix}${rec._id.toString()}`;
    keep.add(requestId);
    await IncomeReceipt.updateOne(
      { userId, requestId },
      {
        $set: {
          sourceId: null,
          kind: "repayment",
          period: periodOf(new Date(rec.recoveredDate)),
          status: "received",
          amountPaise: rec.amountPaise,
          receivedDate: rec.recoveredDate,
          note: `Back from ${r.counterparty}`.slice(0, 280),
        },
        $setOnInsert: { userId, requestId },
      },
      { upsert: true, runValidators: true },
    ).exec();
  }
  await IncomeReceipt.deleteMany({ userId, requestId: { $regex: prefixRe, $nin: [...keep] } }).exec();
}
