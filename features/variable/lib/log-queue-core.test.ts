import { describe, expect, it, vi } from "vitest";
import {
  classifyError,
  classifyResult,
  enqueue,
  flushQueue,
  memoryStore,
  pruneForeign,
  type LogPayload,
} from "./log-queue-core";

function log(id: string, userId?: string): LogPayload {
  return {
    clientId: id,
    dateIso: "2026-12-01T00:00:00.000Z",
    amountPaise: 10_000,
    currency: "INR",
    categoryId: "a".repeat(24),
    note: null,
    ...(userId ? { userId } : {}),
  };
}

describe("classifyResult", () => {
  it("treats ok results as synced", () => {
    expect(classifyResult({ ok: true, data: { id: "x" } })).toEqual({ kind: "ok", id: "x" });
  });
  it("passes on a likely-duplicate count, only when there is one", () => {
    expect(classifyResult({ ok: true, data: { id: "x", likelyDuplicates: 2 } })).toEqual({
      kind: "ok",
      id: "x",
      likelyDuplicates: 2,
    });
    expect(classifyResult({ ok: true, data: { id: "x", likelyDuplicates: 0 } })).toEqual({
      kind: "ok",
      id: "x",
    });
  });
  it("treats validation failures as rejected", () => {
    expect(
      classifyResult({ ok: false, error: { code: "NOT_FOUND", message: "Category not found" } }),
    ).toEqual({ kind: "rejected", code: "NOT_FOUND", message: "Category not found" });
  });
  it("retries unknown server failures", () => {
    expect(classifyResult({ ok: false, error: { code: "UNKNOWN", message: "x" } })).toEqual({
      kind: "retry",
    });
  });
  it("treats a missing result (redirected action) as an expired session", () => {
    expect(classifyResult(undefined)).toEqual({ kind: "auth" });
  });
  it("classifies redirect errors as auth and others as retry", () => {
    expect(classifyError({ digest: "NEXT_REDIRECT;replace;/auth/login;307;" })).toEqual({
      kind: "auth",
    });
    expect(classifyError(new TypeError("Failed to fetch"))).toEqual({ kind: "retry" });
  });
});

describe("flushQueue", () => {
  it("counts only ok results and moves rejections to needs-attention", async () => {
    const store = memoryStore([log("1"), log("2"), log("3")]);
    const send = vi.fn(async (p: LogPayload) =>
      p.clientId === "2"
        ? { ok: false, error: { code: "VALIDATION", message: "Bad" } }
        : { ok: true, data: { id: `srv-${p.clientId}` } },
    );
    const res = await flushQueue(store, send, null, () => 42);
    expect(res.synced).toBe(2);
    expect(res.rejected).toHaveLength(1);
    expect(res.rejected[0]).toMatchObject({ code: "VALIDATION", message: "Bad", at: 42 });
    expect(store.readQueue()).toEqual([]);
    expect(store.readRejected().map((r) => r.payload.clientId)).toEqual(["2"]);
  });

  it("stops on a network failure and keeps the rest in order", async () => {
    const store = memoryStore([log("1"), log("2"), log("3")]);
    let calls = 0;
    const send = vi.fn(async () => {
      calls++;
      if (calls === 2) throw new TypeError("Failed to fetch");
      return { ok: true, data: { id: "x" } };
    });
    const res = await flushQueue(store, send, null);
    expect(res.synced).toBe(1);
    expect(res.remaining).toBe(2);
    expect(store.readQueue().map((i) => i.clientId)).toEqual(["2", "3"]);
  });

  it("keeps logs and flags the session when the action redirects", async () => {
    const store = memoryStore([log("1")]);
    const res = await flushQueue(store, async () => undefined, null);
    expect(res).toMatchObject({ synced: 0, sessionExpired: true, remaining: 1 });
    expect(store.readRejected()).toEqual([]);
  });

  it("only replays logs owned by the current user (legacy logs adopted)", async () => {
    const store = memoryStore([log("1", "u1"), log("2", "u2"), log("3")]);
    const sent: string[] = [];
    const send = vi.fn(async (p: LogPayload) => {
      sent.push(p.clientId);
      return { ok: true, data: { id: "x" } };
    });
    const res = await flushQueue(store, send, "u1");
    expect(sent).toEqual(["1", "3"]);
    expect(res.synced).toBe(2);
    expect(store.readQueue().map((i) => i.clientId)).toEqual(["2"]);
  });
});

describe("queue store helpers", () => {
  it("enqueue is idempotent on clientId", () => {
    const store = memoryStore();
    enqueue(store, log("1"));
    enqueue(store, log("1"));
    expect(store.readQueue()).toHaveLength(1);
  });

  it("pruneForeign drops other users' logs and rejections", () => {
    const store = memoryStore(
      [log("1", "u1"), log("2", "u2")],
      [{ payload: log("3", "u2"), code: "X", message: "x", at: 0 }],
    );
    expect(pruneForeign(store, "u1")).toBe(2);
    expect(store.readQueue().map((i) => i.clientId)).toEqual(["1"]);
    expect(store.readRejected()).toEqual([]);
  });
});
