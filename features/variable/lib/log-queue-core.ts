/**
 * Pure core of the offline expense queue (no DOM, no server action import),
 * so it can be unit-tested with an in-memory store and a mocked sender.
 * `log-queue.ts` binds it to localStorage + `createVariableAction`.
 */

export type LogPayload = {
  clientId: string;
  /** ISO date the user logged for, kept so a late replay isn't re-dated. */
  dateIso: string;
  amountPaise: number;
  currency: string;
  categoryId: string;
  note: string | null;
  /** Absent on logs parked before tags could be set from Quick log. */
  tags?: string[] | undefined;
  /** Paid with this card; absent = UPI, cash or bank. */
  cardId?: string | undefined;
  /** In this group; absent = none. */
  groupId?: string | undefined;
  /**
   * Owner of the log. Items are only ever replayed for this user; a log
   * parked before this field existed has none and is adopted by whoever
   * flushes next.
   */
  userId?: string | undefined;
};

/** A parked log the server refused; kept for the user to review. */
export type RejectedLog = {
  payload: LogPayload;
  code: string;
  message: string;
  /** Epoch ms of the rejection. */
  at: number;
};

/** What a send attempt looked like, independent of transport. */
export type SendClassification =
  /** likelyDuplicates: other entries with the same day, amount and
   *  category (set only when > 0). */
  | { kind: "ok"; id: string; likelyDuplicates?: number }
  /** Server refused the log for good (validation, deleted category, …). */
  | { kind: "rejected"; code: string; message: string }
  /** Server/network hiccup: keep the log and try later. */
  | { kind: "retry" }
  /** Session expired / signed out: keep the log, stop, ask to sign in. */
  | { kind: "auth" };

/** Error codes that may succeed on a later attempt. */
const RETRYABLE_CODES = new Set(["UNKNOWN", "RATE_LIMITED", "BUSY"]);
const AUTH_CODES = new Set(["UNAUTHENTICATED", "UNAUTHORIZED", "SESSION_EXPIRED"]);

function isRedirectError(err: unknown): boolean {
  const e = err as { digest?: unknown; message?: unknown } | null;
  if (!e || typeof e !== "object") return false;
  const digest = typeof e.digest === "string" ? e.digest : "";
  const message = typeof e.message === "string" ? e.message : "";
  return digest.startsWith("NEXT_REDIRECT") || message.includes("NEXT_REDIRECT");
}

/**
 * Map a server-action outcome to a queue decision.
 *
 * A server action whose `requireUser()` redirects (expired / revoked
 * session) does not return an `ActionResult`: the client gets `undefined`
 * (the router follows the redirect) or a NEXT_REDIRECT error. Neither is a
 * rejection of the log itself, so the log must stay queued.
 */
export function classifyResult(res: unknown): SendClassification {
  if (!res || typeof res !== "object" || !("ok" in res)) return { kind: "auth" };
  const r = res as
    | { ok: true; data?: { id?: unknown; likelyDuplicates?: unknown } }
    | { ok: false; error?: { code?: unknown; message?: unknown } };
  if (r.ok === true) {
    const id = typeof r.data?.id === "string" ? r.data.id : "";
    const dupes = r.data?.likelyDuplicates;
    return typeof dupes === "number" && dupes > 0
      ? { kind: "ok", id, likelyDuplicates: dupes }
      : { kind: "ok", id };
  }
  const code = typeof r.error?.code === "string" ? r.error.code : "UNKNOWN";
  const message =
    typeof r.error?.message === "string" ? r.error.message : "Couldn't save";
  if (AUTH_CODES.has(code)) return { kind: "auth" };
  if (RETRYABLE_CODES.has(code)) return { kind: "retry" };
  return { kind: "rejected", code, message };
}

export function classifyError(err: unknown): SendClassification {
  return isRedirectError(err) ? { kind: "auth" } : { kind: "retry" };
}

export type QueueStore = {
  readQueue(): LogPayload[];
  writeQueue(items: LogPayload[]): void;
  readRejected(): RejectedLog[];
  writeRejected(items: RejectedLog[]): void;
};

export type Sender = (p: LogPayload) => Promise<unknown>;

export type FlushResult = {
  synced: number;
  rejected: RejectedLog[];
  /** True when the flush stopped because the session is gone. */
  sessionExpired: boolean;
  /** Logs still waiting (unreachable server, expired session, …). */
  remaining: number;
};

/** Does `item` belong to `userId`? Legacy items (no owner) are adopted. */
export function ownedBy(item: { userId?: string | undefined }, userId: string | null): boolean {
  if (!userId) return true;
  return !item.userId || item.userId === userId;
}

/**
 * Drop parked logs (and rejected ones) that belong to another user. Run on
 * user change so one account's offline logs can never be replayed into a
 * different account on a shared device. Returns how many were removed.
 */
export function pruneForeign(store: QueueStore, userId: string): number {
  const queue = store.readQueue();
  const keep = queue.filter((i) => ownedBy(i, userId));
  const rejected = store.readRejected();
  const keepRejected = rejected.filter((r) => ownedBy(r.payload, userId));
  if (keep.length !== queue.length) store.writeQueue(keep);
  if (keepRejected.length !== rejected.length) store.writeRejected(keepRejected);
  return queue.length - keep.length + (rejected.length - keepRejected.length);
}

export function enqueue(store: QueueStore, p: LogPayload): void {
  const items = store.readQueue();
  if (!items.some((i) => i.clientId === p.clientId)) store.writeQueue([...items, p]);
}

export function addRejected(store: QueueStore, r: RejectedLog): void {
  const items = store.readRejected().filter(
    (i) => i.payload.clientId !== r.payload.clientId,
  );
  store.writeRejected([...items, r]);
}

export function removeRejected(store: QueueStore, clientId: string): void {
  const items = store.readRejected();
  const next = items.filter((i) => i.payload.clientId !== clientId);
  if (next.length !== items.length) store.writeRejected(next);
}

/**
 * Replay parked logs in order for `userId`.
 *  - ok → removed, counted as synced (only real `ok` results count);
 *  - rejected → moved to the needs-attention list (never retried blindly);
 *  - retry / auth → stop; the rest stay parked for the next attempt.
 */
export async function flushQueue(
  store: QueueStore,
  send: Sender,
  userId: string | null,
  now: () => number = Date.now,
): Promise<FlushResult> {
  let synced = 0;
  let sessionExpired = false;
  const rejected: RejectedLog[] = [];

  for (const item of store.readQueue()) {
    if (!ownedBy(item, userId)) continue;
    let verdict: SendClassification;
    try {
      verdict = classifyResult(await send(item));
    } catch (err) {
      verdict = classifyError(err);
    }
    if (verdict.kind === "retry") break;
    if (verdict.kind === "auth") {
      sessionExpired = true;
      break;
    }
    store.writeQueue(store.readQueue().filter((i) => i.clientId !== item.clientId));
    if (verdict.kind === "ok") {
      synced++;
    } else {
      const r: RejectedLog = {
        payload: item,
        code: verdict.code,
        message: verdict.message,
        at: now(),
      };
      addRejected(store, r);
      rejected.push(r);
    }
  }

  const remaining = store.readQueue().filter((i) => ownedBy(i, userId)).length;
  return { synced, rejected, sessionExpired, remaining };
}

/** In-memory store (tests, and the fallback when storage is blocked). */
export function memoryStore(
  queue: LogPayload[] = [],
  rejected: RejectedLog[] = [],
): QueueStore {
  let q = [...queue];
  let r = [...rejected];
  return {
    readQueue: () => [...q],
    writeQueue: (items) => {
      q = [...items];
    },
    readRejected: () => [...r],
    writeRejected: (items) => {
      r = [...items];
    },
  };
}
