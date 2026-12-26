"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDate, toDateInputValue } from "@/lib/format/date";
import { formatCurrency } from "@/lib/format/money";
import { invalidateFor } from "@/lib/query-keys";
import { skipMissedPaymentAction, unskipMissedPaymentAction } from "../actions";
import type { MissedPayment } from "../lib/missed-cycles";

const SHOWN = 3;

type Props = {
  missed: MissedPayment[];
  onRecord: (m: MissedPayment) => void;
  currency: string;
  locale: string;
};

/**
 * Payments from earlier cycles that were never recorded. Asks instead of
 * recording them: each one changes a past month. Hidden when there are none.
 */
export function MissedPaymentsCard({ missed, onRecord, currency, locale }: Props) {
  const queryClient = useQueryClient();
  const [showAll, setShowAll] = useState(false);

  const skip = useMutation({
    mutationFn: (m: MissedPayment) =>
      skipMissedPaymentAction(m.fixedExpenseId, toDateInputValue(new Date(m.cycleStart))),
    onSuccess: async (res, m) => {
      if (!res.ok) toast.error(res.error.message);
      else {
        toast.success(`Skipped ${m.name}`, {
          action: {
            label: "Undo",
            onClick: async () => {
              const r = await unskipMissedPaymentAction(
                m.fixedExpenseId,
                toDateInputValue(new Date(m.cycleStart)),
              ).catch(() => null);
              if (!r?.ok) toast.error(r?.error.message ?? "Couldn't undo");
              await invalidateFor(queryClient, "fixed");
            },
          },
        });
      }
      await invalidateFor(queryClient, "fixed");
    },
  });

  if (missed.length === 0) return null;
  const rows = showAll ? missed : missed.slice(0, SHOWN);

  return (
    <section aria-labelledby="missed-title">
      <Card padding="none" className="overflow-hidden">
        <div className="px-4 pt-4 pb-3">
          <h2 id="missed-title" className="text-sm font-medium text-(--text)">
            {missed.length === 1 ? "1 payment not recorded" : `${missed.length} payments not recorded`}
          </h2>
          <p className="text-xs text-pretty text-(--muted)">
            Their due dates have passed. Record the ones you paid and skip the rest.
          </p>
        </div>
        <ul className="divide-y divide-(--border) border-t border-(--border)">
          {rows.map((m) => {
            const due = formatDate(new Date(m.cycleStart), locale);
            return (
              <li
                key={`${m.fixedExpenseId}:${due}`}
                className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3"
              >
                <div className="min-w-0 flex-1 basis-40">
                  <p className="text-sm font-medium text-pretty text-(--text)">{m.name}</p>
                  <p className="pb-num text-xs text-(--muted)">
                    {formatCurrency(m.amountPaise, currency, locale)}, due {due}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={skip.isPending}
                    onClick={() => skip.mutate(m)}
                    aria-label={`Skip ${m.name}, due ${due}`}
                  >
                    Skip
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={skip.isPending}
                    onClick={() => onRecord(m)}
                    aria-label={`Record ${m.name}, due ${due}`}
                  >
                    Record
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
        {missed.length > SHOWN ? (
          <div className="border-t border-(--border) px-2 py-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={showAll}
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? "Show fewer" : `Show all ${missed.length}`}
            </Button>
          </div>
        ) : null}
      </Card>
    </section>
  );
}
