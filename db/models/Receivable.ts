import { Schema, model, models, type Model, type Types } from "mongoose";

export type ReceivableType =
  | "loan"
  | "deposit"
  | "reimbursement"
  | "advance"
  | "other";

export const RECEIVABLE_TYPES: ReceivableType[] = [
  "loan",
  "deposit",
  "reimbursement",
  "advance",
  "other",
];

export interface ReceivableDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  type: ReceivableType;
  /** Who owes it / where it's held — a person or organisation. */
  counterparty: string;
  /** What it's for (deposit purpose, loan reason). */
  purpose: string | null;
  /** Original amount that went out, in paise. */
  principalPaise: number;
  currency: string;
  /** When the money left. */
  dateOut: Date;
  /** Optional estimated return date. */
  expectedReturnDate: Date | null;
  /** Manually flagged as not coming back. */
  writtenOff: boolean;
  /** Lending lowers free cash in the month it went out and money back
   *  raises it in the month it returns, through linked records (a "Lent"
   *  spending entry and "Money back" income). Absent on items recorded
   *  before this existed: read as false so their past months don't change. */
  countsInFreeCash?: boolean;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const receivableSchema = new Schema<ReceivableDoc>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      required: true,
      enum: RECEIVABLE_TYPES,
    },
    counterparty: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },
    purpose: { type: String, default: null, maxlength: 140 },
    principalPaise: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isInteger(v) && v > 0,
        message: "principalPaise must be a positive integer",
      },
    },
    currency: { type: String, required: true, minlength: 3, maxlength: 3 },
    dateOut: { type: Date, required: true },
    expectedReturnDate: { type: Date, default: null },
    writtenOff: { type: Boolean, default: false },
    countsInFreeCash: { type: Boolean, default: false },
    note: { type: String, default: null, maxlength: 280 },
  },
  { timestamps: true, collection: "receivables" },
);

receivableSchema.index({ userId: 1, dateOut: -1 });
receivableSchema.index({ userId: 1, type: 1 });

export const Receivable: Model<ReceivableDoc> =
  (models.Receivable as Model<ReceivableDoc> | undefined) ??
  model<ReceivableDoc>("Receivable", receivableSchema);
