import { Schema, model, models, type Model, type Types } from "mongoose";

/**
 * A browser push subscription (one per device/browser the user enabled).
 * `endpoint` is the push service URL; `p256dh`/`auth` encrypt the payload.
 * None of it is a credential for Pocketbook itself.
 */
export interface PushSubscriptionDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  endpoint: string;
  p256dh: string;
  auth: string;
  createdAt: Date;
  updatedAt: Date;
}

const pushSubscriptionSchema = new Schema<PushSubscriptionDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    endpoint: { type: String, required: true, maxlength: 2048 },
    p256dh: { type: String, required: true, maxlength: 256 },
    auth: { type: String, required: true, maxlength: 128 },
  },
  { timestamps: true, collection: "push_subscriptions" },
);

// One row per device; a device that signs in as another user moves over.
pushSubscriptionSchema.index({ endpoint: 1 }, { unique: true });
pushSubscriptionSchema.index({ userId: 1 });

export const PushSubscription: Model<PushSubscriptionDoc> =
  (models.PushSubscription as Model<PushSubscriptionDoc> | undefined) ??
  model<PushSubscriptionDoc>("PushSubscription", pushSubscriptionSchema);
