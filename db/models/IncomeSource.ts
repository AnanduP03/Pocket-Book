import { Schema, model, models, type Model, type Types } from "mongoose";

/** "YYYY-MM": the month an amount or a payment belongs to. */
export const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export type PaydayKind = "day" | "last_working_day";
/** `same`: pay for a month arrives in that month. `previous`: it arrives
 *  early the next month (paid in arrears) but still counts for the month
 *  it was earned. */
export type PaidFor = "same" | "previous";

export interface IncomeAmountStep {
  /** First month this amount applies to; it holds until the next step. */
  fromPeriod: string;
  amountPaise: number;
}

/**
 * A regular income (salary, rent, a retainer): one expected payment a
 * month. The amount is a step function over months, so a raise "from
 * March" never touches earlier months. Whether a month's payment actually
 * arrived lives in IncomeReceipt.
 */
export interface IncomeSourceDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  name: string;
  amounts: IncomeAmountStep[];
  paydayKind: PaydayKind;
  /** 1–31, clamped to the month's length. Null for last_working_day. */
  paydayDay: number | null;
  paidFor: PaidFor;
  /** Last month it pays for; null while ongoing. */
  endPeriod: string | null;
  note: string | null;
  /** Created from the old single-figure income entries. */
  legacy: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const stepSchema = new Schema<IncomeAmountStep>(
  {
    fromPeriod: { type: String, required: true, match: PERIOD_RE },
    amountPaise: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isInteger(v) && v > 0,
        message: "amountPaise must be a positive integer",
      },
    },
  },
  { _id: false },
);

const incomeSourceSchema = new Schema<IncomeSourceDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 60 },
    amounts: {
      type: [stepSchema],
      required: true,
      validate: {
        validator: (arr: unknown[]) => Array.isArray(arr) && arr.length >= 1 && arr.length <= 240,
        message: "A source needs at least one amount",
      },
    },
    paydayKind: { type: String, enum: ["day", "last_working_day"], required: true, default: "day" },
    paydayDay: { type: Number, min: 1, max: 31, default: 1 },
    paidFor: { type: String, enum: ["same", "previous"], required: true, default: "same" },
    endPeriod: { type: String, default: null, match: PERIOD_RE },
    note: { type: String, default: null, maxlength: 280 },
    legacy: { type: Boolean, default: false },
  },
  { timestamps: true, collection: "income_sources" },
);

incomeSourceSchema.index({ userId: 1, createdAt: 1 });

export const IncomeSource: Model<IncomeSourceDoc> =
  (models.IncomeSource as Model<IncomeSourceDoc> | undefined) ??
  model<IncomeSourceDoc>("IncomeSource", incomeSourceSchema);
