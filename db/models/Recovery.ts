import { Schema, model, models, type Model, type Types } from "mongoose";

export interface RecoveryDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  receivableId: Types.ObjectId;
  amountPaise: number;
  recoveredDate: Date;
  /** Whether this recovery was also swept into Savings. */
  toSavings: boolean;
  /** Id of the SavingsEntry created by the sweep, so deleting this recovery
   *  can reverse it. Null when not swept. */
  savingsEntryId: string | null;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const recoverySchema = new Schema<RecoveryDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    receivableId: {
      type: Schema.Types.ObjectId,
      ref: "Receivable",
      required: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => Number.isInteger(v) && v > 0,
        message: "amountPaise must be a positive integer",
      },
    },
    recoveredDate: { type: Date, required: true },
    toSavings: { type: Boolean, default: false },
    savingsEntryId: { type: String, default: null },
    note: { type: String, default: null, maxlength: 280 },
  },
  { timestamps: true, collection: "receivable_recoveries" },
);

recoverySchema.index({ userId: 1, receivableId: 1, recoveredDate: -1 });

export const Recovery: Model<RecoveryDoc> =
  (models.Recovery as Model<RecoveryDoc> | undefined) ??
  model<RecoveryDoc>("Recovery", recoverySchema);
