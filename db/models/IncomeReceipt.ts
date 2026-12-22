import { Schema, model, models, type Model, type Types } from "mongoose";
import { PERIOD_RE } from "./IncomeSource";

/** `repayment` is written only by the app: money back on something you
 *  lent (Owed to you), linked through requestId "rec:<receivableId>:<recoveryId>". */
export type OneOffKind = "bonus" | "freelance" | "interest" | "gift" | "refund" | "other" | "repayment";
export const ONE_OFF_KINDS: OneOffKind[] = ["bonus", "freelance", "interest", "gift", "refund", "other", "repayment"];

/**
 * Money that came in. Two shapes:
 *  - a regular source's payment for one month (sourceId set, at most one
 *    per source and month). `skipped` records that it isn't coming.
 *  - a one-off (sourceId null, kind set): a bonus, a freelance job, interest.
 * `period` is the month it counts toward in free cash.
 */
export interface IncomeReceiptDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  sourceId: Types.ObjectId | null;
  kind: OneOffKind | null;
  period: string;
  status: "received" | "skipped";
  /** 0 only when skipped. */
  amountPaise: number;
  /** The day the money arrived; null when skipped. */
  receivedDate: Date | null;
  note: string | null;
  /** Client idempotency key for one-offs. */
  requestId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const incomeReceiptSchema = new Schema<IncomeReceiptDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    sourceId: { type: Schema.Types.ObjectId, ref: "IncomeSource", default: null },
    kind: { type: String, enum: [...ONE_OFF_KINDS, null], default: null },
    period: { type: String, required: true, match: PERIOD_RE },
    status: { type: String, enum: ["received", "skipped"], required: true, default: "received" },
    amountPaise: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isInteger(v) && v >= 0,
        message: "amountPaise must be a whole number of paise",
      },
    },
    receivedDate: { type: Date, default: null },
    note: { type: String, default: null, maxlength: 280 },
    requestId: { type: String, default: null, maxlength: 64 },
  },
  { timestamps: true, collection: "income_receipts" },
);

incomeReceiptSchema.index({ userId: 1, period: -1 });
incomeReceiptSchema.index(
  { userId: 1, sourceId: 1, period: 1 },
  {
    unique: true,
    partialFilterExpression: { sourceId: { $type: "objectId" } },
    name: "uniq_user_source_period",
  },
);
incomeReceiptSchema.index(
  { userId: 1, requestId: 1 },
  {
    unique: true,
    partialFilterExpression: { requestId: { $type: "string" } },
    name: "uniq_user_request",
  },
);

export const IncomeReceipt: Model<IncomeReceiptDoc> =
  (models.IncomeReceipt as Model<IncomeReceiptDoc> | undefined) ??
  model<IncomeReceiptDoc>("IncomeReceipt", incomeReceiptSchema);
