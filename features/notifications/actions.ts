"use server";

import { z } from "zod";
import { deletePushSubscription, savePushSubscription } from "@/db/repositories/push";
import { requireUser } from "@/lib/auth/server";
import { fail, fromUnknown, fromValidation, ok, type ActionResult } from "@/lib/action-result";
import { pushConfig } from "./server/push";

const subscriptionSchema = z.object({
  // Push services are https endpoints run by the browser vendor.
  endpoint: z.url({ protocol: /^https$/ }).max(2048),
  keys: z.object({
    p256dh: z.string().min(1).max(256),
    auth: z.string().min(1).max(128),
  }),
});

/** Save this device's push subscription for the signed-in user. */
export async function subscribePushAction(raw: unknown): Promise<ActionResult<{ subscribed: true }>> {
  const user = await requireUser();
  if (!pushConfig()) return fail("UNAVAILABLE", "Push notifications aren't set up on this server.");
  const parsed = subscriptionSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    await savePushSubscription(user.id, {
      endpoint: parsed.data.endpoint,
      p256dh: parsed.data.keys.p256dh,
      auth: parsed.data.keys.auth,
    });
    return ok({ subscribed: true });
  } catch (err) {
    return fromUnknown(err);
  }
}

/** Forget this device (the browser side unsubscribes itself). */
export async function unsubscribePushAction(endpoint: unknown): Promise<ActionResult<{ subscribed: false }>> {
  const user = await requireUser();
  const parsed = z.string().max(2048).safeParse(endpoint);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    await deletePushSubscription(user.id, parsed.data);
    return ok({ subscribed: false });
  } catch (err) {
    return fromUnknown(err);
  }
}
