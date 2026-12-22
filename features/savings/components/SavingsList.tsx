"use client";

import {
  PiggyBank,
  ArrowDown,
  ArrowUp,
  CalendarCheck,
  HandCoins,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/format/money";
import { formatDate } from "@/lib/format/date";
import type { PlainSavingsEntry } from "@/db/repositories/savings";
import type { SavingsEntryKind } from "@/db/models/SavingsEntry";

type Props = {
  entries: PlainSavingsEntry[];
  /** Next step offered when there are no entries. */
  onAdd?: () => void;
  currency: string;
  locale: string;
  onDelete: (e: PlainSavingsEntry) => void;
  busyId?: string | null;
  /** Goal names by id, so split sweeps say where each part went. */
  goalNames?: Record<string, string>;
};

export const KIND_LABEL: Record<SavingsEntryKind, string> = {
  manual_deposit: "Deposit",
  manual_withdrawal: "Withdrawal",
  month_surplus: "Month-end sweep",
  month_cover: "Shortfall cover",
};

const KIND_ICON = {
  manual_deposit: ArrowUp,
  manual_withdrawal: ArrowDown,
  month_surplus: CalendarCheck,
  month_cover: HandCoins,
};

export function SavingsList({
  entries,
  onAdd,
  currency,
  locale,
  onDelete,
  busyId,
  goalNames = {},
}: Props) {
  if (entries.length === 0) {
    return (
      <EmptyState
        icon={<PiggyBank />}
        title="No savings yet"
        description="Log a deposit, or sweep what's left at month end. This list fills up on its own."
        action={
          onAdd ? (
            <Button type="button" onClick={onAdd}>
              Log a deposit
            </Button>
          ) : null
        }
      />
    );
  }

  return (
    // One divided card, like every other list (docs/design-system.md).
    <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
      {entries.map((e) => {
        const credit = e.amountPaise > 0;
        const Icon = KIND_ICON[e.kind];
        const busy = busyId === e.id;
        return (
          <li
            key={e.id}
            className="flex min-h-14 items-center gap-3 px-4 py-3"
          >
            <span
              aria-hidden
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-tile bg-(--surface-2)"
            >
              <Icon
                className={
                  credit
                    ? "h-4 w-4 text-(--success-text)"
                    : "h-4 w-4 text-(--warning-text)"
                }
                strokeWidth={2.25}
              />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-medium text-(--text)">
                  {KIND_LABEL[e.kind]}
                </p>
                {e.kind === "month_surplus" || e.kind === "month_cover" ? (
                  <Badge tone="muted">Auto</Badge>
                ) : null}
              </div>
              <p className="text-xs text-(--muted)">
                {[
                  formatDate(new Date(e.effectiveDate), locale),
                  e.goalId && goalNames[e.goalId] ? `${credit ? "to" : "from"} ${goalNames[e.goalId]}` : null,
                  e.note,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            </div>
            <p
              className={
                credit
                  ? "shrink-0 pb-num text-sm font-semibold text-(--success-text)"
                  : "shrink-0 pb-num text-sm font-semibold text-(--warning-text)"
              }
            >
              {credit ? "+" : "−"}
              {formatCurrency(Math.abs(e.amountPaise), currency, locale)}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Delete entry"
              disabled={busy}
              onClick={() => onDelete(e)}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
