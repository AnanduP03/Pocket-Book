import { Schema, model, models, type Model } from "mongoose";

/**
 * Tiny per-key counter documents used to serialize read-check-write
 * sequences inside transactions (e.g. "withdraw only if the balance
 * covers it"). Incrementing the same lock doc in two concurrent
 * transactions produces a write conflict, so MongoDB aborts one and
 * `withTransaction` retries it against the committed state.
 *
 * Keys look like `savings:<userId>` or `receivable:<receivableId>`.
 */
export interface MutationLockDoc {
  _id: string;
  n: number;
}

const mutationLockSchema = new Schema<MutationLockDoc>(
  {
    _id: { type: String, required: true },
    n: { type: Number, required: true, default: 0 },
  },
  { collection: "mutation_locks", versionKey: false },
);

export const MutationLock: Model<MutationLockDoc> =
  (models.MutationLock as Model<MutationLockDoc> | undefined) ??
  model<MutationLockDoc>("MutationLock", mutationLockSchema);
