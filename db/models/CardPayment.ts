import { Schema, model, models, type Model, type Types } from "mongoose";

/**
 * "Statement paid": one row per card statement, identified by the date
 * that statement closed. Paying the card is settling money already
 * counted as spending, so this is never an expense.
 */
export interface CardPaymentDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  cardId: Types.ObjectId;
  /** UTC midnight on the day the paid statement closed. */
  closesOn: Date;
  amountPaise: number;
  /** UTC midnight on the day it was paid. */
  paidOn: Date;
  createdAt: Date;
  updatedAt: Date;
}

const cardPaymentSchema = new Schema<CardPaymentDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    cardId: { type: Schema.Types.ObjectId, ref: "Card", required: true },
    closesOn: { type: Date, required: true },
    amountPaise: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isSafeInteger(v) && v >= 0,
        message: "amountPaise must be a whole number of paise",
      },
    },
    paidOn: { type: Date, required: true },
  },
  { timestamps: true, collection: "card_payments" },
);

// One payment mark per statement: marking again replaces it.
cardPaymentSchema.index({ userId: 1, cardId: 1, closesOn: 1 }, { unique: true });

export const CardPayment: Model<CardPaymentDoc> =
  (models.CardPayment as Model<CardPaymentDoc> | undefined) ??
  model<CardPaymentDoc>("CardPayment", cardPaymentSchema);
