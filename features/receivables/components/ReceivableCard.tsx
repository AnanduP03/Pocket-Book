"use client";

import { Pencil, Trash2, ListPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format/money";
import { formatDate } from "@/lib/format/date";
import {
  deriveStatus,
  isOverdue,
  outstandingPaise,
  type ReceivableStatus,
} from "../lib/status";
import { TYPE_LABELS } from "../lib/labels";
import type { PlainReceivable } from "@/db/repositories/receivables";

const STATUS_STYLE: Record<
  ReceivableStatus | "overdue",
  { label: string; className: string }
> = {
  outstanding: { label: "Outstanding", className: "bg-(--warning)/40 text-(--text)" },
  partial: { label: "Partial", className: "bg-(--accent)/30 text-(--text)" },
  settled: { label: "Settled", className: "bg-(--success)/30 text-(--text)" },
  written_off: { label: "Written off", className: "bg-(--surface-2) text-(--muted)" },
  overdue: { label: "Overdue", className: "bg-(--danger)/40 text-(--text)" },
};

export function ReceivableStatusBadge({
  status,
  overdue,
}: {
  status: ReceivableStatus;
  overdue: boolean;
}) {
  const key = overdue ? "overdue" : status;
  const s = STATUS_STYLE[key];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        s.className,
      )}
    >
      {s.label}
    </span>
  );
}

type Props = {
  receivable: PlainReceivable;
  recoveredPaise: number;
  currency: string;
  locale: string;
  onManage: (r: PlainReceivable) => void;
  onEdit: (r: PlainReceivable) => void;
  onDelete: (r: PlainReceivable) => void;
};

export function ReceivableCard({
  receivable,
  recoveredPaise,
  currency,
  locale,
  onManage,
  onEdit,
  onDelete,
}: Props) {
  const status = deriveStatus(
    receivable.principalPaise,
    recoveredPaise,
    receivable.writtenOff,
  );
  const overdue = isOverdue(receivable.expectedReturnDate, status);
  const outstanding = outstandingPaise(receivable.principalPaise, recoveredPaise);

  return (
    <article className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-(--border) bg-(--surface) p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-caption uppercase tracking-[0.14em] text-(--muted)">
              {TYPE_LABELS[receivable.type]}
            </span>
            <ReceivableStatusBadge status={status} overdue={overdue} />
          </div>
          <p className="font-medium text-(--text)">{receivable.counterparty}</p>
          {receivable.purpose ? (
            <p className="text-xs text-(--muted)">{receivable.purpose}</p>
          ) : null}
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold tabular-nums text-(--text)">
            {formatCurrency(outstanding, currency, locale)}
          </p>
          <p className="text-caption text-(--muted)">
            of {formatCurrency(receivable.principalPaise, currency, locale)}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-caption text-(--muted)">
          Out {formatDate(new Date(receivable.dateOut), locale)}
          {receivable.expectedReturnDate
            ? ` · Due ${formatDate(new Date(receivable.expectedReturnDate), locale)}`
            : ""}
        </p>
        <div className="flex items-center gap-1">
          <Button type="button" variant="outline" size="sm" onClick={() => onManage(receivable)}>
            <ListPlus className="h-3.5 w-3.5" aria-hidden />
            Manage
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onEdit(receivable)}
            aria-label="Edit"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onDelete(receivable)}
            aria-label="Delete"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
          </Button>
        </div>
      </div>
    </article>
  );
}
