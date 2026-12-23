import { Schema, model, models, type Model, type Types } from "mongoose";

/**
 * What's known about one card statement, identified by the date it
 * closed: the bank's bill amount, when it was paid, or both. Paying the card is settling money already
 * counted as spending, so this is never an expense.
 */
export interface CardPaymentDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  cardId: Types.ObjectId;
  /** UTC midnight on the day the statement closed. */
  closesOn: Date;
  /** The amount on the bank's bill; null uses what's logged. */
  billedPaise?: number | null;
  /** What was paid; null (with paidOn) until it is. */
  amountPaise: number | null;
  /** UTC midnight on the day it was paid. */
  paidOn: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const paise = (field: string) => ({
  type: Number,
  default: null,
  validate: {
    validator: (v: number | null) => v === null || (Number.isSafeInteger(v) && v >= 0),
    message: `${field} must be a whole number of paise`,
  },
});

const cardPaymentSchema = new Schema<CardPaymentDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    cardId: { type: Schema.Types.ObjectId, ref: "Card", required: true },
    closesOn: { type: Date, required: true },
    billedPaise: paise("billedPaise"),
    amountPaise: paise("amountPaise"),
    paidOn: { type: Date, default: null },
  },
  { timestamps: true, collection: "card_payments" },
);

// One row per statement: saving again replaces it.
cardPaymentSchema.index({ userId: 1, cardId: 1, closesOn: 1 }, { unique: true });

export const CardPayment: Model<CardPaymentDoc> =
  (models.CardPayment as Model<CardPaymentDoc> | undefined) ??
  model<CardPaymentDoc>("CardPayment", cardPaymentSchema);
