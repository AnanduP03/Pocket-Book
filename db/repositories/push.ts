import "server-only";
import { Types } from "mongoose";
import { connectDb } from "@/db/client";
import { PushSubscription } from "@/db/models/PushSubscription";
import { Settings } from "@/db/models/Settings";

export type PlainPushSubscription = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type PushState = { lastSentDay: string | null; sentIds: string[] };

export async function savePushSubscription(
  userId: string,
  sub: PlainPushSubscription,
): Promise<void> {
  await connectDb();
  // Upsert by endpoint: re-subscribing (or another user on this device)
  // moves the row rather than duplicating it.
  await PushSubscription.updateOne(
    { endpoint: sub.endpoint },
    { $set: { userId: new Types.ObjectId(userId), p256dh: sub.p256dh, auth: sub.auth } },
    { upsert: true },
  );
}

export async function deletePushSubscription(userId: string, endpoint: string): Promise<void> {
  await connectDb();
  await PushSubscription.deleteOne({ userId: new Types.ObjectId(userId), endpoint });
}

export async function listPushSubscriptions(userId: string): Promise<PlainPushSubscription[]> {
  await connectDb();
  const rows = await PushSubscription.find({ userId: new Types.ObjectId(userId) })
    .select({ endpoint: 1, p256dh: 1, auth: 1 })
    .lean();
  return rows.map((r) => ({ endpoint: r.endpoint, p256dh: r.p256dh, auth: r.auth }));
}

/** For the push job only: which users have at least one device. */
export async function listUserIdsWithPush(): Promise<string[]> {
  await connectDb();
  const ids = await PushSubscription.distinct("userId");
  return ids.map(String);
}

export async function getPushState(userId: string): Promise<PushState> {
  await connectDb();
  const d = await Settings.findOne({ userId: new Types.ObjectId(userId) })
    .select({ pushState: 1 })
    .lean();
  return {
    lastSentDay: d?.pushState?.lastSentDay ?? null,
    sentIds: d?.pushState?.sentIds ?? [],
  };
}

export async function setPushState(userId: string, state: PushState): Promise<void> {
  await connectDb();
  await Settings.updateOne(
    { userId: new Types.ObjectId(userId) },
    { $set: { pushState: { lastSentDay: state.lastSentDay, sentIds: state.sentIds.slice(-100) } } },
  );
}
