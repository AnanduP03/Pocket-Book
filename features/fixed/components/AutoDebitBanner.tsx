"use client";

import { Zap } from "lucide-react";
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
    <div className="flex items-center gap-3 rounded-[var(--radius-card)] border border-(--border) bg-(--surface) py-3 pl-4 pr-3">
      <span
        aria-hidden
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-(--series-fixed)/20 text-(--series-fixed)"
      >
        <Zap className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-(--text)">
          {count === 1 ? singleName : `${count} auto-debits`}
        </p>
        <p className="pb-num truncate text-xs text-(--muted)">
          {formatCurrency(total, currency, locale)} to confirm
        </p>
      </div>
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
      <Button
        type="button"
        size="sm"
        className="rounded-full"
        onClick={onConfirm}
        disabled={busy}
      >
        Confirm
      </Button>
    </div>
  );
}
