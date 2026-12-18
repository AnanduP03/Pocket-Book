"use client";

import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { formatDate } from "@/lib/format/date";
import { BillCard } from "./BillCard";
import { BillCardMenu, type BillCardActions } from "./BillCardMenu";
import { frequencyLabel } from "../lib/frequency";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import type { PlainCategory } from "@/db/repositories/categories";

type Section = "paid" | "paused" | "ended";

type Props = BillCardActions & {
  fixed: PlainFixedExpense;
  category: PlainCategory | undefined;
  section: Section;
  currency: string;
  locale: string;
  busy?: boolean;
};

const CHIP_LABEL: Record<Section, string> = {
  paid: "Paid",
  paused: "Paused",
  ended: "Ended",
};

/**
 * Dense, low-emphasis card for settled bills — paid this cycle, paused, or
 * ended. Reduces vertical space so these scan quickly beneath the bills
 * that still need attention.
 */
export function CompactBillCard({
  fixed: f,
  category,
  section,
  currency,
  locale,
  busy = false,
  ...actions
}: Props) {
  const freq = frequencyLabel(f.intervalUnit, f.intervalValue);

  const statusText = (() => {
    switch (section) {
      case "paid": {
        const lp = f.lastPaidDate ? new Date(f.lastPaidDate) : null;
        return lp ? `Paid ${formatDate(lp, locale)}` : "Paid";
      }
      case "paused":
        return "Paused";
      case "ended": {
        const end = f.endDate ? new Date(f.endDate) : null;
        return end ? `Ended ${formatDate(end, locale)}` : "Ended";
      }
    }
  })();

  return (
    <BillCard
      density="compact"
      icon={
        category ? (
          <CategoryIcon name={category.icon} color={category.color} size="sm" />
        ) : (
          <span
            aria-hidden
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-input)] bg-(--surface-2)"
          />
        )
      }
      name={f.name}
      isAutoDebit={f.isAutoDebit}
      amountPaise={f.amountPaise}
      currency={currency}
      locale={locale}
      meta={
        <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-(--muted)">
          <span className="truncate">{statusText}</span>
          <span aria-hidden>·</span>
          <span>{freq}</span>
        </div>
      }
      trailing={
        section === "paid" ? undefined : (
          <span className="hidden shrink-0 rounded-full border border-(--border) px-2 py-0.5 text-caption uppercase tracking-[0.14em] text-(--muted) sm:inline">
            {CHIP_LABEL[section]}
          </span>
        )
      }
      menu={
        <BillCardMenu fixed={f} section={section} busy={busy} {...actions} />
      }
    />
  );
}
