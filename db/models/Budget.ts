import { Schema, model, models, type Model, type Types } from "mongoose";

export type BudgetPeriod = "month" | "year";

/**
 * One budget setting for a Variable category, effective from a month.
 * Append-only: editing a budget inserts a new row, so every past month
 * keeps the budget it actually had (features/budgets/lib/budget.ts).
 * amountPaise 0 records "budget removed from this month".
 */
export interface BudgetDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  categoryId: Types.ObjectId;
  /** UTC midnight on the 1st of the month it applies from. */
  effectiveFrom: Date;
  amountPaise: number;
  period: BudgetPeriod;
  rollover: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const budgetSchema = new Schema<BudgetDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    effectiveFrom: { type: Date, required: true },
    amountPaise: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
    period: { type: String, enum: ["month", "year"], required: true },
    rollover: { type: Boolean, required: true, default: false },
  },
  { timestamps: true, collection: "budgets" },
);

// One row per category per month: a second edit in the same month
// replaces that month's row (upsert) instead of stacking duplicates.
budgetSchema.index({ userId: 1, categoryId: 1, effectiveFrom: -1 }, { unique: true });

export const Budget: Model<BudgetDoc> =
  (models.Budget as Model<BudgetDoc> | undefined) ??
  model<BudgetDoc>("Budget", budgetSchema);
