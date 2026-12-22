import "server-only";
import webpush from "web-push";
import {
  deletePushSubscription,
  getPushState,
  listPushSubscriptions,
  listUserIdsWithPush,
  setPushState,
} from "@/db/repositories/push";
import { getSettings } from "@/db/repositories/settings";
import { env } from "@/lib/env";
import { fetchNotifications } from "../queries";
import { planPush } from "../lib/push-plan";

export function pushConfig(): { publicKey: string } | null {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) return null;
  return { publicKey: VAPID_PUBLIC_KEY };
}

let configured = false;
function ensureVapid(): boolean {
  if (configured) return true;
  if (!pushConfig()) return false;
  webpush.setVapidDetails(env.VAPID_SUBJECT!, env.VAPID_PUBLIC_KEY!, env.VAPID_PRIVATE_KEY!);
  configured = true;
  return true;
}

export type PushJobResult = {
  users: number;
  sent: number;
  skipped: number;
  removedDevices: number;
  failed: number;
  /** Users not reached before the time budget ran out (next run gets them). */
  deferred: number;
};

/**
 * One pass over every user with a device. Safe to run at any frequency:
 * `planPush` allows one push per local day, in waking hours, for new items
 * only. Stops early to stay inside the serverless time limit.
 */
export async function runPushJob(now = new Date(), budgetMs = 8_000): Promise<PushJobResult> {
  const result: PushJobResult = { users: 0, sent: 0, skipped: 0, removedDevices: 0, failed: 0, deferred: 0 };
  if (!ensureVapid()) return result;
  const started = Date.now();
  const userIds = await listUserIdsWithPush();
  result.users = userIds.length;

  for (const [i, userId] of userIds.entries()) {
    if (Date.now() - started > budgetMs) {
      result.deferred = userIds.length - i;
      break;
    }
    try {
      const [settings, state] = await Promise.all([getSettings(userId), getPushState(userId)]);
      const items = await fetchNotifications(userId);
      const plan = planPush({ items, ...state, now, timeZone: settings.timeZone });
      if (!plan.send) {
        result.skipped++;
        continue;
      }
      const payload = JSON.stringify({ title: plan.title, body: plan.body, url: plan.url });
      let delivered = 0;
      for (const sub of await listPushSubscriptions(userId)) {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload,
            { TTL: 12 * 60 * 60, urgency: "normal" },
          );
          delivered++;
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          // 404/410: the browser dropped this subscription for good.
          if (status === 404 || status === 410) {
            await deletePushSubscription(userId, sub.endpoint);
            result.removedDevices++;
          } else {
            console.error("[push] send failed", status ?? err);
          }
        }
      }
      if (delivered > 0) {
        await setPushState(userId, { lastSentDay: plan.day, sentIds: plan.sentIds });
        result.sent++;
      } else {
        result.failed++;
      }
    } catch (err) {
      result.failed++;
      console.error("[push] user failed", err);
    }
  }
  return result;
}
