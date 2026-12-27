import { Schema, model, models, type Model, type Types } from "mongoose";

export type IntervalUnit = "day" | "week" | "month" | "year";

export interface FixedExpenseDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  name: string;
  amountPaise: number;
  categoryId: Types.ObjectId;
  isActive: boolean;
  isAutoDebit: boolean;
  startDate: Date;
  intervalValue: number;
  intervalUnit: IntervalUnit;
  endDate: Date | null;
  lastPaidDate: Date | null;
  skippedCycles: Date[];
  /** Cycles (by start date) the user un-paid on an auto-debit bill, so
   *  auto-settle leaves them due instead of re-recording them. */
  heldCycles: Date[];
  /** Cycles that ended before this day are never offered as missed: the
   *  bill was paused, or on another schedule, until then. */
  missedFrom?: Date | null;
  note: string | null;
  /** Charged to this card; null/absent = paid from the bank. */
  cardId?: Types.ObjectId | null;
  /** Payments recorded from now on count towards this group. */
  groupId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const fixedExpenseSchema = new Schema<FixedExpenseDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 60 },
    amountPaise: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isInteger(v) && v > 0,
        message: "amountPaise must be a positive integer",
      },
    },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    isActive: { type: Boolean, required: true, default: true },
    isAutoDebit: { type: Boolean, required: true, default: false },
    startDate: { type: Date, required: true },
    intervalValue: {
      type: Number,
      required: true,
      default: 1,
      validate: {
        validator: (v: number) => Number.isInteger(v) && v >= 1,
        message: "intervalValue must be a positive integer",
      },
    },
    intervalUnit: {
      type: String,
      required: true,
      enum: ["day", "week", "month", "year"],
    },
    endDate: { type: Date, default: null },
    lastPaidDate: { type: Date, default: null },
    skippedCycles: { type: [Date], default: [] },
    heldCycles: { type: [Date], default: [] },
    missedFrom: { type: Date, default: null },
    note: { type: String, default: null, maxlength: 280 },
    cardId: { type: Schema.Types.ObjectId, ref: "Card", default: null },
    groupId: { type: Schema.Types.ObjectId, ref: "Group", default: null },
  },
  { timestamps: true, collection: "fixed_expenses" },
);

fixedExpenseSchema.index({ userId: 1, categoryId: 1 });
fixedExpenseSchema.index({ userId: 1, isActive: 1 });
// Backs the dominant read pattern `find({userId}).sort({name:1})` used by
// listFixed — without it Mongo falls back to in-memory sort.
fixedExpenseSchema.index({ userId: 1, name: 1 });

fixedExpenseSchema.pre("validate", function (this: FixedExpenseDoc) {
  if (this.endDate && this.endDate.getTime() < this.startDate.getTime()) {
    throw new Error("endDate must be on or after startDate");
  }
});

/** Pull a field out of an update doc, whether set top-level or via `$set`.
 *  Returns `undefined` when the update doesn't touch it. */
function updatedField(
  update: Record<string, unknown>,
  key: string,
): Date | null | undefined {
  const set = update.$set as Record<string, unknown> | undefined;
  const raw =
    set && key in set ? set[key] : key in update ? update[key] : undefined;
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  const d = raw instanceof Date ? raw : new Date(raw as string);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

// `pre("validate")` doesn't run for query updates, so guard the
// endDate >= startDate invariant on findOneAndUpdate / updateOne too. When
// the update only touches one side, compare against the stored doc.
async function guardDateOrder(this: {
  getUpdate(): unknown;
  getQuery(): Record<string, unknown>;
  getOptions(): { session?: unknown };
  model: Model<FixedExpenseDoc>;
}): Promise<void> {
  const update = this.getUpdate();
  if (!update || typeof update !== "object" || Array.isArray(update)) return;
  const u = update as Record<string, unknown>;
  let start = updatedField(u, "startDate");
  let end = updatedField(u, "endDate");
  if (start === undefined && end === undefined) return;
  if (end === null) return;
  if (start === undefined || end === undefined) {
    const q = this.model
      .findOne(this.getQuery())
      .select({ startDate: 1, endDate: 1 });
    const session = this.getOptions().session;
    if (session) q.session(session as never);
    const current = await q
      .lean<{ startDate: Date; endDate: Date | null } | null>()
      .exec();
    if (!current) return;
    if (start === undefined) start = current.startDate;
    if (end === undefined) end = current.endDate;
  }
  if (start && end && end.getTime() < start.getTime()) {
    // Named like Mongoose's ValidationError so action layers map it to a
    // VALIDATION failure rather than UNKNOWN.
    throw Object.assign(new Error("endDate must be on or after startDate"), {
      name: "ValidationError",
    });
  }
}

fixedExpenseSchema.pre("findOneAndUpdate", guardDateOrder);
fixedExpenseSchema.pre("updateOne", guardDateOrder);

export const FixedExpense: Model<FixedExpenseDoc> =
  (models.FixedExpense as Model<FixedExpenseDoc> | undefined) ??
  model<FixedExpenseDoc>("FixedExpense", fixedExpenseSchema);
