"use client";

import { useCallback, useEffect, useRef } from "react";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action-result";
import { cancelFor, invalidateFor, type Domain } from "@/lib/query-keys";
import { removeIdsFromData } from "./remove-ids";

type Identified = { id: string };

export type UndoableDeleteOptions<T extends Identified> = {
  /** Query roots whose cached lists should drop the item optimistically. */
  keys: readonly QueryKey[];
  /** Extra cached values to adjust optimistically (e.g. a balance). */
  patches?: readonly {
    key: QueryKey;
    update: (data: unknown, items: T[]) => unknown;
  }[];
  /** Domains to invalidate once the write settles. */
  domains: readonly Domain[];
  /** Deletes one item. */
  action: (id: string) => Promise<ActionResult<unknown>>;
  /** Optional bulk delete (one round-trip for a selection). */
  bulkAction?: (ids: string[]) => Promise<ActionResult<unknown>>;
  /**
   * Re-create a deleted item with the same fields. When given, deletes run
   * immediately and Undo restores; otherwise the delete is deferred for
   * `delayMs` (Undo cancels it) and flushed early on page hide so it is
   * never lost when the tab closes.
   */
  restore?: (item: T) => Promise<ActionResult<unknown>>;
  /** Toast text for a single item ("Deleted \"Rent\""). */
  label: (item: T) => string;
  /** Toast text for a bulk delete of `n` items. */
  bulkLabel?: (n: number) => string;
  delayMs?: number;
};

type Snapshot = [QueryKey, unknown][];

/** Deferred deletes waiting for their undo window, flushed on page hide. */
const pending = new Map<string, () => void>();

function flushPending() {
  for (const run of [...pending.values()]) run();
}

let listening = false;
function ensurePageHideFlush() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("pagehide", flushPending);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushPending();
  });
}

/**
 * Shared "delete with Undo" flow (single + bulk):
 *  - drops the item(s) from every cached list under `keys` right away;
 *  - restore-capable entities delete now and Undo re-creates them;
 *  - others defer the delete for the undo window, flushing on page hide;
 *  - any failure rolls the cache back to the snapshot and toasts the error.
 */
export function useUndoableDelete<T extends Identified>(
  opts: UndoableDeleteOptions<T>,
) {
  const queryClient = useQueryClient();
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  });
  useEffect(() => {
    ensurePageHideFlush();
  }, []);

  const removeOptimistically = useCallback(
    (items: T[]): Snapshot => {
      const { keys, domains, patches = [] } = optsRef.current;
      const ids = new Set(items.map((i) => i.id));
      void cancelFor(queryClient, ...domains);
      const snapshot: Snapshot = [];
      for (const key of keys) {
        for (const [k, data] of queryClient.getQueriesData({ queryKey: key })) {
          const next = removeIdsFromData(data, ids);
          if (next !== data) {
            snapshot.push([k, data]);
            queryClient.setQueryData(k, next);
          }
        }
      }
      for (const p of patches) {
        const data = queryClient.getQueryData(p.key);
        if (data === undefined) continue;
        snapshot.push([p.key, data]);
        queryClient.setQueryData(p.key, p.update(data, items));
      }
      return snapshot;
    },
    [queryClient],
  );

  const rollback = useCallback(
    (snapshot: Snapshot) => {
      for (const [k, data] of snapshot) queryClient.setQueryData(k, data);
    },
    [queryClient],
  );

  const settle = useCallback(
    () => invalidateFor(queryClient, ...optsRef.current.domains),
    [queryClient],
  );

  const run = useCallback(
    (items: T[]) => {
      if (items.length === 0) return;
      const o = optsRef.current;
      const ids = items.map((i) => i.id);
      const snapshot = removeOptimistically(items);
      const text =
        items.length === 1
          ? o.label(items[0]!)
          : (o.bulkLabel?.(items.length) ?? `Deleted ${items.length} items`);
      const del = (): Promise<ActionResult<unknown>> =>
        items.length > 1 && o.bulkAction ? o.bulkAction(ids) : deleteEach(o.action, ids);

      if (o.restore) {
        const restore = o.restore;
        void (async () => {
          const res = await del().catch(() => null);
          if (!res || !res.ok) {
            rollback(snapshot);
            toast.error(res?.error.message ?? "Couldn't delete. Try again.");
            await settle();
            return;
          }
          toast(text, {
            duration: o.delayMs ?? 6000,
            action: {
              label: "Undo",
              onClick: async () => {
                rollback(snapshot);
                const results = await Promise.all(
                  items.map((i) => restore(i).catch(() => null)),
                );
                const failed = results.filter((r) => !r || !r.ok).length;
                if (failed > 0) {
                  toast.error(
                    failed === items.length
                      ? "Couldn't restore it, so it stays deleted"
                      : `Restored ${items.length - failed} of ${items.length}`,
                  );
                } else {
                  toast.success("Restored");
                }
                await settle();
              },
            },
          });
          await settle();
        })();
        return;
      }

      // Deferred path: commit after the undo window (or on page hide).
      const token = ids.join(",") + ":" + Date.now();
      let done = false;
      const commit = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        pending.delete(token);
        void (async () => {
          const res = await del().catch(() => null);
          if (!res || !res.ok) {
            rollback(snapshot);
            toast.error(res?.error.message ?? "Couldn't delete. Try again.");
          }
          await settle();
        })();
      };
      const timer = setTimeout(commit, o.delayMs ?? 6000);
      pending.set(token, commit);

      toast(text, {
        duration: o.delayMs ?? 6000,
        action: {
          label: "Undo",
          onClick: () => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            pending.delete(token);
            rollback(snapshot);
          },
        },
      });
    },
    [removeOptimistically, rollback, settle],
  );

  return {
    deleteOne: useCallback((item: T) => run([item]), [run]),
    deleteMany: run,
  };
}

async function deleteEach(
  action: (id: string) => Promise<ActionResult<unknown>>,
  ids: string[],
): Promise<ActionResult<unknown>> {
  const results = await Promise.all(ids.map((id) => action(id)));
  return results.find((r) => !r.ok) ?? { ok: true, data: null };
}
