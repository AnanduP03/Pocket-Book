"use client";

import { useSyncExternalStore } from "react";
import { createVariableAction } from "../actions";
import {
  classifyError,
  classifyResult,
  enqueue,
  flushQueue,
  pruneForeign,
  removeRejected,
  type FlushResult,
  type LogPayload,
  type QueueStore,
  type RejectedLog,
} from "./log-queue-core";

/**
 * Offline-tolerant expense logging.
 *
 * Every log carries a client-generated `clientId` (idempotency key) and the
 * owner's `userId`. If the server action can't be reached the log is parked
 * in localStorage and replayed later; because the server de-dupes on
 * `clientId`, a replay of a request that actually landed (response lost)
 * never double-inserts. Logs the server refuses move to a "needs attention"
 * list instead of being dropped silently.
 */
export type { LogPayload, RejectedLog, FlushResult } from "./log-queue-core";

export type LogOutcome =
  | { status: "saved"; id: string; likelyDuplicates?: number }
  | { status: "queued" }
  /** Session expired: parked, will sync after the user signs back in. */
  | { status: "signed-out" }
  | { status: "failed"; message: string };

const QUEUE_KEY = "pocketbook:log-queue:v1";
const REJECTED_KEY = "pocketbook:log-queue:rejected:v1";
export const QUEUE_EVENT = "pocketbook:log-queue-changed";

function readJson<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeJson<T>(key: string, items: T[]): void {
  try {
    if (items.length === 0) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    /* storage full / blocked: nothing more we can do */
  }
  bump();
  window.dispatchEvent(new Event(QUEUE_EVENT));
}

const store: QueueStore = {
  readQueue: () => readJson<LogPayload>(QUEUE_KEY),
  writeQueue: (items) => writeJson(QUEUE_KEY, items),
  readRejected: () => readJson<RejectedLog>(REJECTED_KEY),
  writeRejected: (items) => writeJson(REJECTED_KEY, items),
};

/** Current owner, set by LogQueueSync from the server-rendered session. */
let currentUserId: string | null = null;

export function setQueueOwner(userId: string | null): void {
  if (currentUserId === userId) return;
  currentUserId = userId;
  if (userId) pruneForeign(store, userId);
  bump();
  window.dispatchEvent(new Event(QUEUE_EVENT));
}

/**
 * Drop every parked and rejected log on this device. For an explicit
 * sign-out flow (lib/pwa/sign-out.ts) that wants a clean slate; the normal
 * path is `setQueueOwner`, which only drops other users' logs.
 */
export function clearLogQueue(): void {
  store.writeQueue([]);
  store.writeRejected([]);
}

export function makeLogPayload(
  args: Omit<LogPayload, "clientId" | "dateIso" | "userId"> & {
    date: Date;
    userId?: string | null | undefined;
  },
): LogPayload {
  const { date, userId, ...rest } = args;
  const owner = userId ?? currentUserId;
  return {
    ...rest,
    clientId: crypto.randomUUID(),
    dateIso: date.toISOString(),
    ...(owner ? { userId: owner } : {}),
  };
}

function post(p: LogPayload) {
  return createVariableAction({
    date: new Date(p.dateIso),
    amountPaise: p.amountPaise,
    currency: p.currency,
    categoryId: p.categoryId,
    note: p.note,
    tags: p.tags ?? [],
    cardId: p.cardId ?? null,
    groupId: p.groupId ?? null,
    clientId: p.clientId,
  });
}

export async function sendLog(p: LogPayload): Promise<LogOutcome> {
  let verdict;
  try {
    verdict = classifyResult(await post(p));
  } catch (err) {
    verdict = classifyError(err);
  }
  switch (verdict.kind) {
    case "ok":
      return verdict.likelyDuplicates
        ? { status: "saved", id: verdict.id, likelyDuplicates: verdict.likelyDuplicates }
        : { status: "saved", id: verdict.id };
    case "rejected":
      return { status: "failed", message: verdict.message };
    case "auth":
      enqueue(store, p);
      return { status: "signed-out" };
    case "retry":
      // Network / transport failure (not a validation error): keep the log.
      enqueue(store, p);
      return { status: "queued" };
  }
}

let flushing = false;

/** Replay parked logs for the current owner. */
export async function flushLogQueue(): Promise<FlushResult> {
  if (flushing) return { synced: 0, rejected: [], sessionExpired: false, remaining: queuedLogCount() };
  flushing = true;
  try {
    return await flushQueue(store, post, currentUserId);
  } finally {
    flushing = false;
  }
}

export function queuedLogs(): LogPayload[] {
  return store
    .readQueue()
    .filter((i) => !currentUserId || !i.userId || i.userId === currentUserId);
}

export function queuedLogCount(): number {
  return queuedLogs().length;
}

export function rejectedLogs(): RejectedLog[] {
  return store
    .readRejected()
    .filter(
      (r) => !currentUserId || !r.payload.userId || r.payload.userId === currentUserId,
    );
}

export function discardRejected(clientId: string): void {
  removeRejected(store, clientId);
}

/** Try a rejected log again (same clientId, so it can't double-insert). */
export async function retryRejected(r: RejectedLog): Promise<LogOutcome> {
  const outcome = await sendLog(r.payload);
  if (outcome.status !== "failed") removeRejected(store, r.payload.clientId);
  return outcome;
}

// --- React subscription (pending + needs-attention counts) -----------------

let version = 0;
function bump() {
  version++;
}

function subscribe(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === QUEUE_KEY || e.key === REJECTED_KEY) {
      bump();
      cb();
    }
  };
  window.addEventListener(QUEUE_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(QUEUE_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** Re-renders whenever the queue changes; SSR sees 0. */
function useQueueVersion(): number {
  return useSyncExternalStore(subscribe, () => version, () => -1);
}

export function useQueuedLogCount(): number {
  const v = useQueueVersion();
  return v < 0 ? 0 : queuedLogCount();
}

export function useRejectedLogs(): RejectedLog[] {
  const v = useQueueVersion();
  // Snapshot per version so consumers get a stable array between changes.
  return v < 0 ? EMPTY : cachedRejected(v);
}

const EMPTY: RejectedLog[] = [];
let rejectedCache: { v: number; items: RejectedLog[] } | null = null;
function cachedRejected(v: number): RejectedLog[] {
  if (!rejectedCache || rejectedCache.v !== v) {
    rejectedCache = { v, items: rejectedLogs() };
  }
  return rejectedCache.items;
}
