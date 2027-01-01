import { Schema, model, models, type Model, type Types } from "mongoose";

export interface VariableExpenseDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  date: Date;
  amountPaise: number;
  currency: string;
  categoryId: Types.ObjectId;
  note: string | null;
  /** Who was paid, when a Shortcut read it off the payment screen. Teaches
   *  category suggestions; `note` stays what the user typed. */
  payee?: string | null;
  /** Lightweight free-form tags ("guilt", "gift", "late-night", "needed").
   *  Used by the monthly reflection card to surface patterns. */
  tags: string[];
  /** The card it was paid with; null/absent = UPI, cash or bank. */
  cardId?: Types.ObjectId | null;
  /** What it was for (a trip, the bike); null/absent = no group. */
  groupId?: Types.ObjectId | null;
  /** Client-generated idempotency key. Lets an offline-queued or retried
   *  log be replayed without creating a duplicate. */
  clientId?: string | undefined;
  createdAt: Date;
  updatedAt: Date;
}

const variableSchema = new Schema<VariableExpenseDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    date: { type: Date, required: true },
    amountPaise: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isInteger(v) && v > 0,
        message: "amountPaise must be a positive integer",
      },
    },
    currency: { type: String, required: true, trim: true, minlength: 3, maxlength: 3 },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    note: { type: String, default: null, maxlength: 280 },
    payee: { type: String, maxlength: 80 },
    clientId: { type: String, maxlength: 64 },
    cardId: { type: Schema.Types.ObjectId, ref: "Card", default: null },
    groupId: { type: Schema.Types.ObjectId, ref: "Group", default: null },
    tags: {
      type: [String],
      default: [],
      validate: {
        validator: (arr: unknown[]) =>
          Array.isArray(arr) &&
          arr.length <= 6 &&
          arr.every(
            (t) => typeof t === "string" && t.length >= 1 && t.length <= 24,
          ),
        message: "Up to 6 tags, each 1–24 characters",
      },
    },
  },
  { timestamps: true, collection: "variable_expenses" },
);

// Partial so the many rows without a clientId (API, imports, legacy) don't collide.
variableSchema.index(
  { userId: 1, clientId: 1 },
  { unique: true, partialFilterExpression: { clientId: { $type: "string" } } },
);

// Covers the list sort `{ date: -1, _id: -1 }` and keyset (`before`) paging;
// its `{ userId, date }` prefix serves every date-range query.
variableSchema.index({ userId: 1, date: -1, _id: -1 });
// Category-filtered lists / usage counts, sorted by date.
variableSchema.index({ userId: 1, categoryId: 1, date: -1 });
variableSchema.index({ userId: 1, tags: 1 });
variableSchema.index({ userId: 1, groupId: 1, date: -1 });

export const VariableExpense: Model<VariableExpenseDoc> =
  (models.VariableExpense as Model<VariableExpenseDoc> | undefined) ??
  model<VariableExpenseDoc>("VariableExpense", variableSchema);
