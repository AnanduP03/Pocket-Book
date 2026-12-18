import { Schema, model, models, type Model } from "mongoose";

export interface RateLimitDoc {
  key: string;
  count: number;
  resetAt: Date;
}

const rateLimitSchema = new Schema<RateLimitDoc>(
  {
    key: { type: String, required: true, unique: true },
    count: { type: Number, required: true, default: 0 },
    resetAt: { type: Date, required: true },
  },
  { collection: "rate_limits", versionKey: false },
);

// Mongo's TTL monitor deletes the document once its window has passed.
rateLimitSchema.index({ resetAt: 1 }, { expireAfterSeconds: 0 });

export const RateLimit: Model<RateLimitDoc> =
  (models.RateLimit as Model<RateLimitDoc> | undefined) ??
  model<RateLimitDoc>("RateLimit", rateLimitSchema);
