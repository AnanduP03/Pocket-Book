import { Schema, model, models, type Model, type Types } from "mongoose";

/**
 * What spending was for ("Kashmir trip", "Bike"), across categories.
 * Expenses, bills and bill payments point at it (`groupId`), at most one
 * each, so group totals never overlap. Dates are optional: with them it's
 * something like a trip, without them it stays open.
 */
export interface GroupDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  name: string;
  startDate: Date | null;
  endDate: Date | null;
  plannedPaise: number | null;
  /** Off: its spending stays out of category budgets (never out of free cash). */
  countsInBudgets: boolean;
  /** Not offered for new expenses any more; its page and totals stay. */
  finished: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const groupSchema = new Schema<GroupDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 40 },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    plannedPaise: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null) => v === null || (Number.isInteger(v) && v > 0),
        message: "plannedPaise must be a positive integer",
      },
    },
    countsInBudgets: { type: Boolean, required: true, default: true },
    finished: { type: Boolean, required: true, default: false },
  },
  { timestamps: true, collection: "groups" },
);

groupSchema.index({ userId: 1, createdAt: 1 });

export const Group: Model<GroupDoc> =
  (models.Group as Model<GroupDoc> | undefined) ?? model<GroupDoc>("Group", groupSchema);
