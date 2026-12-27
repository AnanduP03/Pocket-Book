"use client";

import { useCallback } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { deleteVariableAction } from "../actions";
import { makeLogPayload, sendLog, type LogPayload } from "../lib/log-queue";
import { DEFAULT_TIME_ZONE, addUtcDays, todayInTimeZone } from "@/lib/format/date";
import { invalidateFor } from "@/lib/query-keys";

export type LogArgs = {
  amountPaise: number;
  categoryId: string;
  categoryName?: string | undefined;
  currency: string;
  note: string | null;
  /** Calendar days before today in `timeZone` (0 = today, 1 = yesterday). */
  daysAgo?: number | undefined;
  /** An explicit calendar date (UTC midnight); wins over `daysAgo`. */
  date?: Date | undefined;
  tags?: string[] | undefined;
  /** Paid with this card; null or absent = UPI, cash or bank. */
  cardId?: string | null | undefined;
  /** In this group; null or absent = none. */
  groupId?: string | null | undefined;
  /** Its name, so the message says where the expense went. */
  groupName?: string | undefined;
};

function reconcile(queryClient: QueryClient): Promise<void> {
  return invalidateFor(queryClient, "variable");
}

async function runLog(
  queryClient: QueryClient,
  args: LogArgs,
  payload: LogPayload,
): Promise<void> {
  const where = [args.categoryName ? ` · ${args.categoryName}` : "", args.groupName ? `, in ${args.groupName}` : ""].join("");
  const id = toast.loading("Logging…");
  const outcome = await sendLog(payload);

  if (outcome.status === "saved") {
    const dupe = outcome.likelyDuplicates ?? 0;
    // Same day, amount and category as an existing entry: say so and keep
    // Undo in reach for longer. It's saved either way; never block a log.
    const show = dupe > 0 ? toast.warning : toast.success;
    show(dupe > 0 ? `Logged${where}. Looks like a repeat` : `Logged${where}`, {
      id,
      ...(dupe > 0
        ? {
            description: `You already have ${dupe === 1 ? "an entry" : `${dupe} entries`} for this amount and category on that day. Undo if it was logged twice.`,
          }
        : {}),
      duration: dupe > 0 ? 10_000 : 6000,
      action: {
        label: "Undo",
        onClick: async () => {
          const res = await deleteVariableAction(outcome.id).catch(() => null);
          if (res?.ok) toast.success("Removed");
          else toast.error(res ? res.error.message : "Couldn't undo: you're offline. Delete it from Spending later.");
          await reconcile(queryClient);
        },
      },
    });
    await reconcile(queryClient);
  } else if (outcome.status === "signed-out") {
    toast(`Saved on this device${where}. Sign in again to sync it.`, {
      id,
      duration: 6000,
    });
  } else if (outcome.status === "queued") {
    toast(`Saved offline${where}. It'll sync when you're back online.`, {
      id,
      duration: 5000,
    });
  } else {
    toast.error(outcome.message, {
      id,
      // Same payload (same clientId), so a retry can't double-insert.
      action: {
        label: "Retry",
        onClick: () => void runLog(queryClient, args, payload),
      },
    });
  }
}

/**
 * Fire-and-forget expense logging with instant feedback:
 *  - callers can close their sheet / reset inputs immediately,
 *  - one toast moves loading → logged (Undo) / saved offline / failed (Retry),
 *  - an unreachable server parks the log in a queue that syncs later.
 *
 * The log is dated with the user's calendar "today" in `timeZone` (the
 * Settings value; defaults to IST), so a 00:00–05:30 IST log lands on the
 * IST date rather than the previous UTC date.
 */
export function useLogExpense(timeZone: string = DEFAULT_TIME_ZONE) {
  const queryClient = useQueryClient();
  return useCallback(
    (args: LogArgs) => {
      void runLog(
        queryClient,
        args,
        makeLogPayload({
          date: args.date ?? addUtcDays(todayInTimeZone(timeZone), -(args.daysAgo ?? 0)),
          amountPaise: args.amountPaise,
          currency: args.currency,
          categoryId: args.categoryId,
          note: args.note,
          ...(args.tags && args.tags.length > 0 ? { tags: args.tags } : {}),
          ...(args.cardId ? { cardId: args.cardId } : {}),
          ...(args.groupId ? { groupId: args.groupId } : {}),
        }),
      );
    },
    [queryClient, timeZone],
  );
}
