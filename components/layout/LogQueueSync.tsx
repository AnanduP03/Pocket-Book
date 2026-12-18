"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import {
  discardRejected,
  flushLogQueue,
  queuedLogCount,
  retryRejected,
  setQueueOwner,
  useRejectedLogs,
} from "@/features/variable/lib/log-queue";
import { invalidateFor } from "@/lib/query-keys";
import { formatCurrency } from "@/lib/format/money";
import { formatDate } from "@/lib/format/date";

/**
 * Replays expenses that were logged while offline. Runs on app start and
 * whenever the browser regains connectivity.
 *
 * `userId` scopes the queue: logs parked by another account on this device
 * are dropped (never replayed into this one) when the signed-in user
 * changes. Logs the server refuses land in a "needs attention" list with a
 * Review sheet, instead of disappearing silently.
 */
export function LogQueueSync({ userId }: { userId?: string | undefined }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const rejected = useRejectedLogs();
  const [reviewOpen, setReviewOpen] = useState(false);

  // Scope (and prune) the queue for the signed-in user before any flush.
  useEffect(() => {
    setQueueOwner(userId ?? null);
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    async function sync() {
      if (queuedLogCount() === 0 || !navigator.onLine) return;
      const res = await flushLogQueue();
      if (cancelled) return;
      if (res.synced > 0) {
        toast.success(
          res.synced === 1
            ? "Synced 1 offline expense"
            : `Synced ${res.synced} offline expenses`,
        );
      }
      if (res.rejected.length > 0) {
        const n = res.rejected.length;
        toast.error(
          n === 1
            ? "1 offline expense couldn't be saved"
            : `${n} offline expenses couldn't be saved`,
          {
            duration: 10_000,
            action: { label: "Review", onClick: () => setReviewOpen(true) },
          },
        );
      }
      if (res.sessionExpired) {
        toast("Sign in again to sync your offline expenses", { duration: 8000 });
      }
      if (res.synced > 0) {
        await invalidateFor(queryClient, "variable");
        router.refresh();
      }
    }
    void sync();
    window.addEventListener("online", sync);
    return () => {
      cancelled = true;
      window.removeEventListener("online", sync);
    };
  }, [router, queryClient, userId]);

  const retry = useCallback(
    async (clientId: string) => {
      const item = rejected.find((r) => r.payload.clientId === clientId);
      if (!item) return;
      const outcome = await retryRejected(item);
      if (outcome.status === "saved") {
        toast.success("Saved");
        await invalidateFor(queryClient, "variable");
      } else if (outcome.status === "failed") {
        toast.error(outcome.message);
      } else {
        toast("Still offline — it'll sync when you're back");
      }
    },
    [rejected, queryClient],
  );

  return (
    <Sheet open={reviewOpen && rejected.length > 0} onOpenChange={setReviewOpen}>
      <SheetContent side="bottom" className="gap-4 overflow-y-auto rounded-t-[var(--radius-card)]">
        <SheetHeader>
          <SheetTitle>Needs attention</SheetTitle>
          <SheetDescription>
            These offline expenses were refused by the server — often because
            their category was deleted. Retry or discard each one.
          </SheetDescription>
        </SheetHeader>
        <ul className="flex flex-col divide-y divide-(--border)">
          {rejected.map((r) => (
            <li key={r.payload.clientId} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium tabular-nums text-(--text)">
                  {formatCurrency(r.payload.amountPaise, r.payload.currency)}
                  <span className="ml-2 text-xs font-normal text-(--muted)">
                    {formatDate(new Date(r.payload.dateIso))}
                  </span>
                </p>
                {r.payload.note ? (
                  <p className="truncate text-xs text-(--muted)">{r.payload.note}</p>
                ) : null}
                <p className="text-xs text-(--danger-fg)">{r.message}</p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="min-h-11"
                onClick={() => void retry(r.payload.clientId)}
              >
                Retry
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="min-h-11"
                onClick={() => discardRejected(r.payload.clientId)}
              >
                Discard
              </Button>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
