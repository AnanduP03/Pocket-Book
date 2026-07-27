"use server";

import { revalidatePath } from "next/cache";
import {
  tokenInputSchema,
  type TokenExpiryPreset,
} from "@/features/settings/schema";
import { generateToken } from "@/lib/api-tokens/token";
import {
  createApiToken,
  deleteApiToken,
  type PlainApiToken,
} from "@/db/repositories/api-tokens";
import { requireUser } from "@/lib/auth/server";

type Ok<T> = { ok: true; data: T };
type Fail = {
  ok: false;
  error: { code: string; message: string; field?: string | undefined };
};
export type ActionResult<T> = Ok<T> | Fail;

function fromUnknown(err: unknown): Fail {
  const message = err instanceof Error ? err.message : "Unexpected error";
  return { ok: false, error: { code: "UNKNOWN", message } };
}

function fromValidation(error: {
  issues: { path: PropertyKey[]; message: string }[];
}): Fail {
  const first = error.issues[0];
  return {
    ok: false,
    error: {
      code: "VALIDATION",
      field: typeof first?.path[0] === "string" ? first.path[0] : undefined,
      message: first?.message ?? "Invalid input",
    },
  };
}

const DAY_MS = 86_400_000;

function resolveExpiry(
  preset: TokenExpiryPreset,
  customDate: Date | null | undefined,
  now: number,
): Date | null {
  switch (preset) {
    case "never":
      return null;
    case "custom":
      return customDate ?? null;
    case "7d":
      return new Date(now + 7 * DAY_MS);
    case "30d":
      return new Date(now + 30 * DAY_MS);
    case "60d":
      return new Date(now + 60 * DAY_MS);
    case "90d":
      return new Date(now + 90 * DAY_MS);
  }
}

/** The plaintext token is returned exactly once, here, and never persisted. */
export type CreatedToken = { token: PlainApiToken; secret: string };

export async function createTokenAction(
  raw: unknown,
): Promise<ActionResult<CreatedToken>> {
  const user = await requireUser();
  const parsed = tokenInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);

  const now = Date.now();
  const expiresAt = resolveExpiry(
    parsed.data.expiry,
    parsed.data.customDate,
    now,
  );
  if (expiresAt && expiresAt.getTime() <= now) {
    return {
      ok: false,
      error: {
        code: "VALIDATION",
        field: "customDate",
        message: "Expiry must be in the future",
      },
    };
  }

  try {
    const generated = generateToken();
    const token = await createApiToken(user.id, {
      name: parsed.data.name,
      scopes: parsed.data.scopes,
      expiresAt,
      tokenHash: generated.hash,
      last4: generated.last4,
    });
    revalidatePath("/settings");
    return { ok: true, data: { token, secret: generated.raw } };
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function deleteTokenAction(
  id: string,
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  try {
    const deleted = await deleteApiToken(user.id, id);
    if (!deleted) {
      return {
        ok: false,
        error: { code: "NOT_FOUND", message: "Token not found" },
      };
    }
    revalidatePath("/settings");
    return { ok: true, data: { id } };
  } catch (err) {
    return fromUnknown(err);
  }
}
