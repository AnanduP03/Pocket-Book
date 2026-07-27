"use client";

import { type ReactNode } from "react";
import { Zap } from "lucide-react";
import { SwipeRow } from "@/components/ui/swipe-row";
import { formatCurrency } from "@/lib/format/money";
import { cn } from "@/lib/utils";

type SwipeAction = {
  visual: { label: string; icon: ReactNode; bgClass: string };
  run: () => void;
};

type Props = {
  /** Category icon (or a placeholder) rendered at the leading edge. */
  icon: ReactNode;
  name: string;
  isAutoDebit: boolean;
  amountPaise: number;
  currency: string;
  locale: string;
  /** Rendered under the name — relative due, recurrence, paid date, etc. */
  meta?: ReactNode;
  /** Rendered to the right of the amount — e.g. a status chip. */
  trailing?: ReactNode;
  /** The overflow menu (BillCardMenu). */
  menu: ReactNode;
  /** Full-width row beneath the header — e.g. inline quick actions. */
  footer?: ReactNode;
  density?: "comfortable" | "compact";
  /** Draws the danger left-border accent (used for overdue bills). */
  accent?: boolean;
  swipe?: {
    rightAction?: SwipeAction | null;
    leftAction?: SwipeAction | null;
    disabled?: boolean;
  };
};

/**
 * Shared presentational shell for a single bill row. Both
 * `UpcomingBillCard` and `CompactBillCard` compose it so the icon / name /
 * amount / menu layout and swipe wiring live in exactly one place. Purely
 * presentational — all behavior arrives via slots and callbacks.
 */
export function BillCard({
  icon,
  name,
  isAutoDebit,
  amountPaise,
  currency,
  locale,
  meta,
  trailing,
  menu,
  footer,
  density = "comfortable",
  accent = false,
  swipe,
}: Props) {
  const compact = density === "compact";

  return (
    <li>
      <SwipeRow
        className="rounded-[var(--radius-card)]"
        disabled={swipe?.disabled ?? false}
        rightAction={swipe?.rightAction ?? null}
        leftAction={swipe?.leftAction ?? null}
      >
        <div
          className={cn(
            "rounded-[var(--radius-card)] border border-(--border) bg-(--surface)",
            accent && "border-l-[3px] border-l-(--danger)",
          )}
        >
          <div
            className={cn(
              "flex items-center gap-3 px-4",
              compact ? "py-2" : "py-3",
            )}
          >
            {icon}

            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <p className="truncate text-sm font-medium text-(--text)">
                  {name}
                </p>
                {isAutoDebit ? (
                  <Zap
                    aria-label="Auto-debit"
                    className="h-3 w-3 shrink-0 text-(--muted)"
                  />
                ) : null}
              </div>
              {meta ? <div className="min-w-0">{meta}</div> : null}
            </div>

            <p
              className={cn(
                "shrink-0 tabular-nums font-semibold text-(--text)",
                compact ? "text-sm" : "text-sm sm:text-base",
              )}
            >
              {formatCurrency(amountPaise, currency, locale)}
            </p>

            {trailing}
            {menu}
          </div>

          {footer ? <div className="px-4 pb-3">{footer}</div> : null}
        </div>
      </SwipeRow>
    </li>
  );
}
