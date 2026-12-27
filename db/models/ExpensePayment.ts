import { Schema, model, models, type Model, type Types } from "mongoose";

export interface ExpensePaymentDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  fixedExpenseId: Types.ObjectId;
  paidDate: Date;
  /** UTC-midnight start of the billing cycle this payment settles. Null on
   *  legacy rows recorded before cycles were stored. Unique per
   *  (user, expense, cycle) so double-submits can't double-pay. */
  cycleStart: Date | null;
  amountPaise: number;
  note: string | null;
  /** "Did you use it this cycle?" recorded inline at mark-paid (or via
   *  the dashboard prompt). null = unknown / not asked yet, true / false
   *  feed the subscription-review deck. */
  usedThisCycle: boolean | null;
  /** The card the bill was charged to when this was recorded, so moving the
   *  bill to another card later doesn't move past charges. */
  cardId?: Types.ObjectId | null;
  /** The group the bill was in when this was recorded, so moving the bill
   *  later doesn't move past payments. */
  groupId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const expensePaymentSchema = new Schema<ExpensePaymentDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    fixedExpenseId: {
      type: Schema.Types.ObjectId,
      ref: "FixedExpense",
      required: true,
    },
    paidDate: { type: Date, required: true },
    cycleStart: { type: Date, default: null },
    amountPaise: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isInteger(v) && v > 0,
        message: "amountPaise must be a positive integer",
      },
    },
    note: { type: String, default: null, maxlength: 280 },
    usedThisCycle: { type: Boolean, default: null },
    cardId: { type: Schema.Types.ObjectId, ref: "Card", default: null },
    groupId: { type: Schema.Types.ObjectId, ref: "Group", default: null },
  },
  { timestamps: true, collection: "expense_payments" },
);

expensePaymentSchema.index({ userId: 1, fixedExpenseId: 1, paidDate: -1 });
expensePaymentSchema.index({ userId: 1, paidDate: 1 });
// Month attribution (listPaymentsAttributedToRange): its $or needs an index
// per branch; the cycleStart branch otherwise scans every user payment.
expensePaymentSchema.index({ userId: 1, cycleStart: 1 });
expensePaymentSchema.index({ userId: 1, groupId: 1 });
// Partial: legacy rows without a cycleStart are not constrained.
expensePaymentSchema.index(
  { userId: 1, fixedExpenseId: 1, cycleStart: 1 },
  {
    unique: true,
    partialFilterExpression: { cycleStart: { $type: "date" } },
    name: "uniq_user_expense_cycle",
  },
);

export const ExpensePayment: Model<ExpensePaymentDoc> =
  (models.ExpensePayment as Model<ExpensePaymentDoc> | undefined) ??
  model<ExpensePaymentDoc>("ExpensePayment", expensePaymentSchema);
