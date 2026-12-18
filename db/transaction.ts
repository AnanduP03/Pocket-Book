import "server-only";
import mongoose, { type ClientSession } from "mongoose";
import { connectDb } from "@/db/client";
import { MutationLock } from "@/db/models/MutationLock";

/**
 * Run `fn` inside a MongoDB transaction (requires a replica set, see
 * db/client.ts). `withTransaction` may invoke `fn` more than once on
 * transient errors / write conflicts, so `fn` must be side-effect free
 * outside the session.
 */
export async function runInTransaction<T>(
  fn: (session: ClientSession) => Promise<T>,
): Promise<T> {
  await connectDb();
  const session = await mongoose.startSession();
  try {
    let result: T | undefined;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result as T;
  } finally {
    await session.endSession();
  }
}

/**
 * Take a write lock on `key` for the rest of the transaction. Any other
 * transaction touching the same key conflicts and is retried after this
 * one commits, which makes read-check-write sequences safe.
 */
export async function lockKey(
  key: string,
  session: ClientSession,
): Promise<void> {
  await MutationLock.updateOne(
    { _id: key },
    { $inc: { n: 1 } },
    { upsert: true, session },
  ).exec();
}

/** Mongo duplicate-key error (E11000), as thrown by the driver. */
export function isDuplicateKeyError(err: unknown): boolean {
  const e = err as { code?: unknown; writeErrors?: { code?: unknown }[] } | null;
  if (!e || typeof e !== "object") return false;
  if (e.code === 11000) return true;
  return Array.isArray(e.writeErrors)
    ? e.writeErrors.some((w) => w?.code === 11000)
    : false;
}
