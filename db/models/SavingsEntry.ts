import { Schema, model, models, type Model, type Types } from "mongoose";

export type SavingsEntryKind =
  | "manual_deposit"
  | "manual_withdrawal"
  | "month_surplus"
  | "month_cover";

export interface SavingsEntryDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  amountPaise: number; // signed: positive = credit, negative = debit
  kind: SavingsEntryKind;
  effectiveDate: Date;
  note: string | null;
  /** Optional named-goal allocation. Null = general (legacy) entry. */
  goalId: string | null;
  /** "YYYY-MM" of the month a `month_surplus` / `month_cover` entry closes
   *  out. Null for manual entries and legacy rows. Together with
   *  `periodSlot` it backs a partial unique index that makes sweeps and
   *  covers idempotent per month. */
  periodKey: string | null;
  /** Position of this entry within a split sweep (0..n-1). Slot 0 always
   *  exists for a swept month, so a second concurrent sweep collides on it. */
  periodSlot: number | null;
  createdAt: Date;
  updatedAt: Date;
}

const savingsSchema = new Schema<SavingsEntryDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    amountPaise: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isInteger(v) && v !== 0,
        message: "amountPaise must be a non-zero integer",
      },
    },
    kind: {
      type: String,
      enum: [
        "manual_deposit",
        "manual_withdrawal",
        "month_surplus",
        "month_cover",
      ],
      required: true,
    },
    effectiveDate: { type: Date, required: true },
    note: { type: String, default: null, maxlength: 280 },
    goalId: { type: String, default: null, maxlength: 40 },
    periodKey: {
      type: String,
      default: null,
      match: /^\d{4}-\d{2}$/,
    },
    periodSlot: { type: Number, default: null, min: 0 },
  },
  { timestamps: true, collection: "savings_entries" },
);

savingsSchema.index({ userId: 1, effectiveDate: -1 });
savingsSchema.index({ userId: 1, kind: 1, effectiveDate: 1 });
savingsSchema.index({ userId: 1, goalId: 1, effectiveDate: 1 });
// One sweep / one cover per user per month. Partial so manual entries and
// legacy rows (no periodKey) are unconstrained.
savingsSchema.index(
  { userId: 1, kind: 1, periodKey: 1, periodSlot: 1 },
  {
    unique: true,
    partialFilterExpression: { periodKey: { $type: "string" } },
    name: "uniq_user_kind_period_slot",
  },
);

export const SavingsEntry: Model<SavingsEntryDoc> =
  (models.SavingsEntry as Model<SavingsEntryDoc> | undefined) ??
  model<SavingsEntryDoc>("SavingsEntry", savingsSchema);
