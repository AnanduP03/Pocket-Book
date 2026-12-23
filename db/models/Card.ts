import { Schema, model, models, type Model, type Types } from "mongoose";

/**
 * A credit card, by nickname only: no card numbers are ever stored.
 * Expenses and bills point at it (`cardId`) to say how they were paid;
 * its statements are derived (features/cards/lib/statement.ts).
 * Removing a card archives it, so past expenses keep their label.
 */
export interface CardDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  name: string;
  /** Day of the month the statement closes (clamped to the month's end). */
  statementDay: number;
  /** Days from the statement to its due date. */
  dueDays: number;
  archived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const cardSchema = new Schema<CardDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 40 },
    statementDay: { type: Number, required: true, min: 1, max: 31 },
    dueDays: { type: Number, required: true, min: 1, max: 60, default: 20 },
    archived: { type: Boolean, required: true, default: false },
  },
  { timestamps: true, collection: "cards" },
);

cardSchema.index({ userId: 1, createdAt: 1 });

export const Card: Model<CardDoc> =
  (models.Card as Model<CardDoc> | undefined) ?? model<CardDoc>("Card", cardSchema);
