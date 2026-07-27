"use client";

import { Zap, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/format/money";
import type { HeroViewModel } from "../lib/hero-view-model";
import { cn } from "@/lib/utils";
import type { PlainFixedExpense } from "@/db/repositories/fixed";

type Props = {
  vm: HeroViewModel;
  pendingAutoDebit: PlainFixedExpense[];
  autoDebitBusy: boolean;
  onConfirmAutoDebit: () => void;
  onReviewAutoDebit: () => void;
  currency: string;
  locale: string;
};

/**
 * Composed hero card for /fixed. Absorbs what used to be three separate
 * blocks (FixedAnchorBar, AutoDebitBanner, and the bottom Annual outlay
 * footer). Dumb renderer — all numbers come from `vm` (see hero-view-model).
 */
export function FixedHeroCard({
  vm,
  pendingAutoDebit,
  autoDebitBusy,
  onConfirmAutoDebit,
  onReviewAutoDebit,
  currency,
  locale,
}: Props) {
  const { thisMonth, annual } = vm;
  const progressPct =
    thisMonth.duePaise > 0
      ? Math.min(
          100,
          Math.round((thisMonth.paidPaise / thisMonth.duePaise) * 100),
        )
      : 0;

  const heroNumberClass = cn(
    "font-display text-3xl tabular-nums tracking-tight sm:text-4xl",
    thisMonth.allPaid ? "text-(--success)" : "text-(--text)",
  );

  const caption = thisMonth.nothingDue
    ? "Nothing due this month"
    : thisMonth.allPaid
      ? "All paid for this month"
      : "Remaining this month";

  const pendingCount = pendingAutoDebit.length;
  const autoDebitTotal = pendingAutoDebit.reduce(
    (s, f) => s + f.amountPaise,
    0,
  );
  const showReview = pendingCount > 1;
  const [firstPending] = pendingAutoDebit;
  const singleAutoDebitName = pendingCount === 1 ? firstPending?.name : null;

  return (
    <section
      aria-label="This month summary"
      className="rounded-[var(--radius-card)] border border-(--border) bg-(--surface)"
    >
      <div className="flex flex-col gap-4 px-5 py-4">
        <div aria-live="polite" className="flex flex-col gap-1">
          <p className="text-[11px] uppercase tracking-[0.18em] text-(--muted)">
            This month
          </p>
          <p className={heroNumberClass}>
            {formatCurrency(thisMonth.remainingPaise, currency, locale)}
          </p>
          <p className="text-xs text-(--muted)">{caption}</p>
        </div>
        {!thisMonth.nothingDue ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-xs text-(--muted)">
                Paid{" "}
                <span className="tabular-nums text-(--text)">
                  {formatCurrency(thisMonth.paidPaise, currency, locale)}
                </span>
                of
                <span className="tabular-nums">
                  {formatCurrency(thisMonth.duePaise, currency, locale)}
                </span>
              </p>

              <p className="tabular-nums text-xs font-medium text-(--muted)">
                {progressPct}%
              </p>
            </div>
            <div
              role="progressbar"
              aria-label="This month paid vs due"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-1.5 w-full overflow-hidden rounded-full bg-(--surface-2)"
            >
              <div
                className={cn(
                  "h-full transition-[width] duration-300 motion-reduce:transition-none",
                  thisMonth.allPaid ? "bg-(--success)" : "bg-(--accent)",
                )}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        ) : null}
      </div>

      {annual.totalPaise > 0 ? (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-(--border) px-5 py-3">
          <p className="tabular-nums text-sm text-(--text)">
            ≈ {formatCurrency(annual.totalPaise, currency, locale)}
            <span className="ml-1 text-xs text-(--muted)">/ year</span>
            <span className="ml-3 text-xs text-(--muted)">
              (≈ {formatCurrency(annual.monthlyEquivPaise, currency, locale)}/mo
              avg)
            </span>
          </p>
          <p className="text-[11px] text-(--muted)">
            {annual.monthlyBills}{" "}
            {annual.monthlyBills === 1 ? "monthly bill" : "monthly bills"}
            {" · "}
            {annual.subscriptions}{" "}
            {annual.subscriptions === 1 ? "subscription" : "subscriptions"}
          </p>
        </div>
      ) : null}

      {pendingCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--border) bg-(--accent)/10 px-5 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Zap aria-hidden className="h-4 w-4 shrink-0 text-(--text)" />
            <p className="min-w-0 text-sm text-(--text)">
              {pendingCount === 1
                ? `Auto-debit to confirm — ${singleAutoDebitName} · ${formatCurrency(autoDebitTotal, currency, locale)}`
                : `${pendingCount} auto-debits to confirm · ${formatCurrency(autoDebitTotal, currency, locale)}`}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {showReview ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onReviewAutoDebit}
                disabled={autoDebitBusy}
              >
                Review
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              onClick={onConfirmAutoDebit}
              disabled={autoDebitBusy}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
              {pendingCount === 1 ? "Confirm" : "Confirm all"}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
