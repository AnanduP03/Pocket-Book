"use client";

import {
  useMutation,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import { toast } from "sonner";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import { invalidateFor, qk } from "@/lib/query-keys";
import type { ActionResult } from "../actions";

type Snapshot = PlainFixedExpense[];

type Opts<TVars, TData> = {
  mutationFn: (vars: TVars) => Promise<ActionResult<TData>>;
  busyId: (vars: TVars) => string;
  patch: (vars: TVars, current: PlainFixedExpense) => PlainFixedExpense;
  successMessage: string;
  errorMessage: string;
  /** Adds an Undo action to the success toast (e.g. unmark a payment). */
  undo?: (vars: TVars) => Promise<ActionResult<unknown>>;
};

/**
 * Centralizes the optimistic-update + invalidate flow shared by
 * markPaid / unmarkPaid / skipCycle / unskipCycle on /fixed.
 *
 * The optimistic patch is rolled back both when the action throws and when
 * it returns `{ ok: false }`. Always invalidates the whole `fixed` domain
 * (list, auto-debit, payments, history) plus the dashboard.
 */
export function useFixedOptimisticMutation<TVars, TData>(
  opts: Opts<TVars, TData>,
  setBusyId: (id: string | null) => void,
): UseMutationResult<
  ActionResult<TData>,
  Error,
  TVars,
  { snapshot: Snapshot | undefined }
> {
  const queryClient = useQueryClient();

  const rollback = (snapshot: Snapshot | undefined) => {
    if (snapshot) queryClient.setQueryData<Snapshot>(qk.fixed.list, snapshot);
  };

  return useMutation({
    mutationFn: opts.mutationFn,
    onMutate: async (vars) => {
      const id = opts.busyId(vars);
      setBusyId(id);
      await queryClient.cancelQueries({ queryKey: qk.fixed.all });
      const previous = queryClient.getQueryData<Snapshot>(qk.fixed.list);
      if (previous) {
        queryClient.setQueryData<Snapshot>(
          qk.fixed.list,
          previous.map((f) => (f.id === id ? opts.patch(vars, f) : f)),
        );
      }
      return { snapshot: previous };
    },
    // Handled here, so the global mutation error toast is skipped.
    meta: { handlesErrors: true },
    onError: (_err, _vars, ctx) => {
      rollback(ctx?.snapshot);
      toast.error(opts.errorMessage);
    },
    onSettled: async () => {
      setBusyId(null);
      await invalidateFor(queryClient, "fixed");
    },
    onSuccess: (res, vars, ctx) => {
      if (!res.ok) {
        rollback(ctx?.snapshot);
        toast.error(res.error.message);
        return;
      }
      const undo = opts.undo;
      toast.success(opts.successMessage, {
        ...(undo
          ? {
              action: {
                label: "Undo",
                onClick: async () => {
                  const r = await undo(vars).catch(() => null);
                  if (!r || !r.ok) {
                    toast.error(r?.error.message ?? "Couldn't undo");
                  }
                  await invalidateFor(queryClient, "fixed");
                },
              },
            }
          : {}),
      });
    },
  });
}
