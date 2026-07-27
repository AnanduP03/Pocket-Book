"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Zap } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { confirmAutoDebitAction } from "../actions";
import { formatCurrency } from "@/lib/format/money";
import type { PlainFixedExpense } from "@/db/repositories/fixed";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pending: PlainFixedExpense[];
  currency: string;
  locale: string;
};

export function AutoDebitReviewSheet({
  open,
  onOpenChange,
  pending,
  currency,
  locale,
}: Props) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (ids: string[]) => confirmAutoDebitAction(ids),
    onSuccess: async (res, ids) => {
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(
        `Confirmed ${res.data.confirmed} auto-debit${res.data.confirmed === 1 ? "" : "s"}`,
      );
      await queryClient.invalidateQueries({ queryKey: ["fixed"] });
      await queryClient.invalidateQueries({ queryKey: ["auto-debit"] });
      // Close the sheet only if we confirmed all remaining items.
      if (ids.length >= pending.length) onOpenChange(false);
    },
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[80vh]">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-(--muted)" aria-hidden />
            Review auto-debits
          </SheetTitle>
        </SheetHeader>
        <ul className="mt-4 flex flex-col gap-2">
          {pending.map((f) => (
            <li
              key={f.id}
              className="flex items-center gap-3 rounded-[var(--radius-card)] border border-(--border) bg-(--surface) px-4 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-(--text)">
                  {f.name}
                </p>
                <p className="truncate text-xs text-(--muted)">
                  {formatCurrency(f.amountPaise, currency, locale)}
                </p>
              </div>
              <Button
                type="button"
                variant={"outline"}
                size="sm"
                onClick={() => mutation.mutate([f.id])}
                disabled={mutation.isPending}
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                Confirm
              </Button>
            </li>
          ))}
        </ul>
        <div className="mt-6 border-t border-(--border) pt-4">
          <Button
            type="button"
            size="sm"
            onClick={() => mutation.mutate(pending.map((f) => f.id))}
            disabled={mutation.isPending || pending.length === 0}
            className="w-full"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
            Confirm all
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
