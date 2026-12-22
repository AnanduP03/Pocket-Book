"use client";

import { Pencil, Trash2, Wallet } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format/money";
import { formatDate } from "@/lib/format/date";
import type { PlainIncomeEntry } from "@/db/repositories/income";

type Props = {
  entries: PlainIncomeEntry[];
  /** Next step offered when there are no entries. */
  onAdd?: () => void;
  currency: string;
  locale: string;
  onEdit: (e: PlainIncomeEntry) => void;
  onDelete: (e: PlainIncomeEntry) => void;
  busyId?: string | null;
};

export function IncomeList({
  entries,
  onAdd,
  currency,
  locale,
  onEdit,
  onDelete,
  busyId,
}: Props) {
  if (entries.length === 0) {
    return (
      <EmptyState
        icon={<Wallet />}
        title="No income yet"
        description="A rough monthly figure is enough. Free cash starts from it: income minus bills minus spending."
        action={
          onAdd ? (
            <Button type="button" onClick={onAdd}>
              Add income
            </Button>
          ) : null
        }
      />
    );
  }

  return (
    // One divided card, like every other list (docs/design-system.md).
    <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
      {entries.map((e, idx) => {
        const isLatest = idx === 0;
        const busy = busyId === e.id;
        return (
          <li
            key={e.id}
            className="flex min-h-14 items-center gap-3 px-4 py-3"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <p className="pb-num text-base font-semibold text-(--text)">
                  {formatCurrency(e.amountPaise, currency, locale)}
                </p>
                {isLatest ? (
                  <span className="rounded-full bg-(--success)/30 px-2 py-0.5 font-semibold eyebrow text-(--text)">
                    Active
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 truncate text-xs text-(--muted)">
                Effective {formatDate(new Date(e.effectiveDate), locale)}
                {e.note ? ` · ${e.note}` : ""}
              </p>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Edit ${formatCurrency(e.amountPaise, currency, locale)}`}
                disabled={busy}
                onClick={() => onEdit(e)}
              >
                <Pencil className="h-4 w-4" aria-hidden />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Delete income entry"
                disabled={busy}
                onClick={() => onDelete(e)}
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
