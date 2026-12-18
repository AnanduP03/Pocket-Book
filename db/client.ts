import mongoose, { type Mongoose } from "mongoose";
import { MONGODB_URI } from "@/lib/config";

/**
 * DEPLOYMENT REQUIREMENT: MongoDB must run as a replica set (a single-node
 * replica set is fine locally: `mongod --replSet rs0` + `rs.initiate()`), or
 * be a sharded cluster / Atlas. Every money-moving write (mark-paid,
 * savings sweeps / withdrawals, receivable recoveries, cascading deletes)
 * runs inside a multi-document transaction, which a standalone mongod
 * rejects. `connectDb()` checks the topology once and logs a loud error if
 * transactions are unavailable.
 *
 * Indexes: `autoIndex` is disabled in production so app boot never builds
 * indexes on live collections. Run `pnpm db:sync-indexes` as a deploy step.
 */

type Cache = {
  conn: Mongoose | null;
  promise: Promise<Mongoose> | null;
  topologyChecked: boolean;
  transactionsSupported: boolean | null;
};

const globalCache = globalThis as unknown as { __mongoose?: Cache };
const cache: Cache = (globalCache.__mongoose ??= {
  conn: null,
  promise: null,
  topologyChecked: false,
  transactionsSupported: null,
});

export async function connectDb(): Promise<Mongoose> {
  if (cache.conn) return cache.conn;
  if (!cache.promise) {
    mongoose.set("strictQuery", true);
    cache.promise = mongoose.connect(MONGODB_URI, {
      bufferCommands: false,
      serverSelectionTimeoutMS: 5_000,
      autoIndex: process.env.NODE_ENV !== "production",
    });
  }
  try {
    cache.conn = await cache.promise;
  } catch (err) {
    cache.promise = null;
    throw err;
  }
  if (!cache.topologyChecked) {
    cache.topologyChecked = true;
    void checkTransactionSupport(cache.conn);
  }
  return cache.conn;
}

async function checkTransactionSupport(conn: Mongoose): Promise<boolean> {
  try {
    const db = conn.connection.db;
    if (!db) return false;
    const hello = (await db.admin().command({ hello: 1 })) as {
      setName?: string;
      msg?: string;
    };
    const supported = Boolean(hello.setName) || hello.msg === "isdbgrid";
    cache.transactionsSupported = supported;
    if (!supported) {
      console.error(
        "[db] MongoDB is a standalone server: multi-document transactions " +
          "are unavailable, so payments, savings and receivable writes will " +
          "fail. Run MongoDB as a replica set (e.g. `mongod --replSet rs0` " +
          "then `rs.initiate()`), or use Atlas.",
      );
    }
    return supported;
  } catch (err) {
    console.warn("[db] could not determine replica-set status", err);
    return false;
  }
}

/** Whether the connected deployment supports transactions (replica set or
 *  mongos). Resolves after connecting. */
export async function transactionsSupported(): Promise<boolean> {
  const conn = await connectDb();
  if (cache.transactionsSupported !== null) return cache.transactionsSupported;
  return checkTransactionSupport(conn);
}

export async function disconnectDb(): Promise<void> {
  if (cache.conn) {
    await cache.conn.disconnect();
    cache.conn = null;
    cache.promise = null;
    cache.topologyChecked = false;
    cache.transactionsSupported = null;
  }
}
