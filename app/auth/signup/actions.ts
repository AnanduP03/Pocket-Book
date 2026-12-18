"use server";

import { headers } from "next/headers";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import {
  createUser,
  equalizeHashTiming,
  findUserByEmail,
} from "@/db/repositories/users";
import {
  fail,
  fromUnknown,
  fromValidation,
  ok,
  type ActionResult,
} from "@/lib/action-result";
import { signupInputSchema } from "./schema";

export type SignupResult = ActionResult<{ userId: string }>;

/**
 * Deliberately neutral: it doesn't say the email is registered (and carries
 * no `field`), only points at sign-in. Without email verification signup can't
 * be fully enumeration-proof — success signs the user straight in — so this
 * plus the per-IP limit and equal-time hashing is the practical bound.
 */
const SIGNUP_UNAVAILABLE = fail(
  "SIGNUP_FAILED",
  "We couldn't create an account with these details. If you already have an account, sign in instead.",
);

export async function signupAction(raw: unknown): Promise<SignupResult> {
  const parsed = signupInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);

  const ip = clientIp(await headers());
  const limit = await consumeRateLimit(`signup:ip:${ip}`, 5, 60 * 60, {
    failClosed: true,
  });
  if (!limit.ok) {
    return fail(
      "RATE_LIMITED",
      "Too many sign-up attempts. Try again later.",
    );
  }
  try {
    const existing = await findUserByEmail(parsed.data.email);
    if (existing) {
      // createUser spends a bcrypt hash; match that so timing doesn't leak.
      await equalizeHashTiming(parsed.data.password);
      return SIGNUP_UNAVAILABLE;
    }
    const user = await createUser(parsed.data);
    return ok({ userId: user.id });
  } catch (err) {
    const e = err as { code?: number; keyPattern?: Record<string, unknown> };
    if (e?.code === 11000 && e.keyPattern?.email) return SIGNUP_UNAVAILABLE;
    return fromUnknown(err);
  }
}
