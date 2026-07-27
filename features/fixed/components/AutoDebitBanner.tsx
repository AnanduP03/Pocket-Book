"use client";

import { CheckCircle2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format/money";
import type { PlainFixedExpense } from "@/db/repositories/fixed";

type Props = {
  pending: PlainFixedExpense[];
  busy: boolean;
  onConfirm: () => void;
  onReview: () => void;
  currency: string;
  locale: string;
};

/**
 * Prompt to confirm auto-debited bills that have renewed. Extracted from
 * the old hero card so it can sit as its own attention-grabbing banner.
 * Renders nothing when there's nothing to confirm.
 */
export function AutoDebitBanner({
  pending,
  busy,
  onConfirm,
  onReview,
  currency,
  locale,
}: Props) {
  const count = pending.length;
  if (count === 0) return null;

  const total = pending.reduce((s, f) => s + f.amountPaise, 0);
  const showReview = count > 1;
  const [first] = pending;
  const singleName = count === 1 ? first?.name : null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-(--border) bg-(--accent)/10 px-5 py-3">
      <div className="flex min-w-0 items-center gap-2">
        <Zap aria-hidden className="h-4 w-4 shrink-0 text-(--text)" />
        <p className="min-w-0 text-sm text-(--text)">
          {count === 1
            ? `Auto-debit to confirm — ${singleName} · ${formatCurrency(total, currency, locale)}`
            : `${count} auto-debits to confirm · ${formatCurrency(total, currency, locale)}`}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {showReview ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onReview}
            disabled={busy}
          >
            Review
          </Button>
        ) : null}
        <Button type="button" size="sm" onClick={onConfirm} disabled={busy}>
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
          {count === 1 ? "Confirm" : "Confirm all"}
        </Button>
      </div>
    </div>
  );
}
