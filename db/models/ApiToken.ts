import { Schema, model, models, type Model, type Types } from "mongoose";

export interface ApiTokenDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  name: string;
  /** SHA-256 hex digest of the plaintext token — the plaintext is never stored. */
  tokenHash: string;
  /** Last 4 chars of the plaintext, for a masked display hint. */
  last4: string;
  /** Granted scopes, e.g. ["variable:write", "variable:read"]. */
  scopes: string[];
  /** Null = never expires. */
  expiresAt: Date | null;
  lastUsedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const apiTokenSchema = new Schema<ApiTokenDoc>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },
    tokenHash: { type: String, required: true },
    last4: { type: String, required: true, maxlength: 8 },
    scopes: { type: [String], required: true, default: [] },
    expiresAt: { type: Date, default: null },
    lastUsedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "api_tokens" },
);

apiTokenSchema.index({ tokenHash: 1 }, { unique: true });
apiTokenSchema.index({ userId: 1, createdAt: -1 });

export const ApiToken: Model<ApiTokenDoc> =
  (models.ApiToken as Model<ApiTokenDoc> | undefined) ??
  model<ApiTokenDoc>("ApiToken", apiTokenSchema);
