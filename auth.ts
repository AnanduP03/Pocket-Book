import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { authConfig } from "@/auth.config";
import {
  findUserByEmail,
  verifyPassword,
} from "@/db/repositories/users";

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(200),
});

const LOGIN_WINDOW_SEC = 15 * 60;
/** Guesses one client may make against one account per window. */
const LOGIN_PER_EMAIL_IP = 10;
/**
 * Ceiling across all clients for one account. Much higher than the per-IP
 * limit so an attacker on a few addresses can't lock the real owner out, but
 * still bounds a distributed guessing run.
 */
const LOGIN_PER_EMAIL_GLOBAL = 100;
const LOGIN_PER_IP = 40;

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      authorize: async (raw, request) => {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;
        // Throttle credential stuffing. Fail closed: if the limiter's store
        // is down we refuse rather than allow unlimited guesses.
        const ip = clientIp(request.headers);
        const strict = { failClosed: true };
        const limits = await Promise.all([
          consumeRateLimit(`login:ip:${ip}`, LOGIN_PER_IP, LOGIN_WINDOW_SEC, strict),
          consumeRateLimit(
            `login:email-ip:${email}:${ip}`,
            LOGIN_PER_EMAIL_IP,
            LOGIN_WINDOW_SEC,
            strict,
          ),
          consumeRateLimit(
            `login:email:${email}`,
            LOGIN_PER_EMAIL_GLOBAL,
            LOGIN_WINDOW_SEC,
            strict,
          ),
        ]);
        if (limits.some((l) => !l.ok)) return null;

        const user = await findUserByEmail(email);
        // Always run bcrypt (against a dummy hash when the account doesn't
        // exist) so response time doesn't reveal which emails are registered.
        const ok = await verifyPassword(password, user?.passwordHash);
        if (!user || !ok) return null;
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          sessionVersion: user.sessionVersion,
        };
      },
    }),
  ],
});
