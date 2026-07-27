"use client";

import {
  CheckCircle2,
  History,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  SkipForward,
  Trash2,
  Undo2,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SwipeRow } from "@/components/ui/swipe-row";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { formatCurrency } from "@/lib/format/money";
import { formatDate } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import { daysBetween, nextRenewalDate, ruleOf } from "../lib/billing";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import type { PlainCategory } from "@/db/repositories/categories";

export type FixedCardSection =
  | "overdue"
  | "skipped"
  | "upcoming"
  | "paid"
  | "paused"
  | "ended";

type Props = {
  fixed: PlainFixedExpense;
  category: PlainCategory | undefined;
  section: FixedCardSection;
  currency: string;
  locale: string;
  onEdit: (f: PlainFixedExpense) => void;
  onHistory: (f: PlainFixedExpense) => void;
  onMarkPaid: (f: PlainFixedExpense) => void;
  onUnmarkPaid: (f: PlainFixedExpense) => void;
  onSkip: (f: PlainFixedExpense) => void;
  onUnskip: (f: PlainFixedExpense) => void;
  onToggleActive: (f: PlainFixedExpense) => void;
  onDelete: (f: PlainFixedExpense) => void;
  /** When true, also render the small status chip at the row's right
   *  edge. Used inside the merged Quiet section where headers no longer
   *  distinguish Paid / Paused / Ended. */
  showStatusChip?: boolean;
  busy?: boolean;
};

function hintText(
  f: PlainFixedExpense,
  section: FixedCardSection,
  locale: string,
): string {
  switch (section) {
    case "overdue": {
      const next = nextRenewalDate(ruleOf(f), new Date());
      const days = next ? daysBetween(next, new Date()) : 0;
      return days > 0 ? `Overdue by ${days}d` : "Overdue";
    }
    case "skipped":
      return "Skipped this cycle";
    case "upcoming": {
      const next = nextRenewalDate(ruleOf(f), new Date());
      return next ? `due ${formatDate(next, locale)}` : "upcoming";
    }
    case "paid": {
      const lp = f.lastPaidDate ? new Date(f.lastPaidDate) : null;
      return lp ? `paid ${formatDate(lp, locale)}` : "paid";
    }
    case "paused":
      return "paused";
    case "ended": {
      const end = f.endDate ? new Date(f.endDate) : null;
      return end ? `ended ${formatDate(end, locale)}` : "ended";
    }
  }
}

function statusChipLabel(section: FixedCardSection): string | null {
  switch (section) {
    case "paid":
      return "Paid";
    case "paused":
      return "Paused";
    case "ended":
      return "Ended";
    default:
      return null;
  }
}

export function FixedCard({
  fixed: f,
  category,
  section,
  currency,
  locale,
  onEdit,
  onHistory,
  onMarkPaid,
  onUnmarkPaid,
  onSkip,
  onUnskip,
  onToggleActive,
  onDelete,
  showStatusChip = false,
  busy,
}: Props) {
  const hint = hintText(f, section, locale);
  const isOverdue = section === "overdue";
  const isSkipped = section === "skipped";
  const swipeDisabled = busy || !f.isActive;

  const rightAction = isOverdue
    ? {
        visual: {
          label: "Mark paid",
          icon: <CheckCircle2 className="h-4 w-4" aria-hidden />,
          bgClass: "bg-(--success)/40",
        },
        run: () => onMarkPaid(f),
      }
    : isSkipped
      ? {
          visual: {
            label: "Undo skip",
            icon: <Undo2 className="h-4 w-4" aria-hidden />,
            bgClass: "bg-(--accent)/40",
          },
          run: () => onUnskip(f),
        }
      : null;

  const leftAction = isOverdue
    ? {
        visual: {
          label: "Skip",
          icon: <SkipForward className="h-4 w-4" aria-hidden />,
          bgClass: "bg-(--warning)/40",
        },
        run: () => onSkip(f),
      }
    : null;

  const chip = showStatusChip ? statusChipLabel(section) : null;

  return (
    <li>
      <SwipeRow
        className="rounded-[var(--radius-card)]"
        disabled={swipeDisabled}
        rightAction={rightAction}
        leftAction={leftAction}
      >
        <div
          className={cn(
            "flex items-center gap-3 rounded-[var(--radius-card)] border border-(--border) bg-(--surface) px-4 py-3",
            isOverdue && "border-l-[3px] border-l-(--danger)",
          )}
        >
          {category ? (
            <CategoryIcon
              name={category.icon}
              color={category.color}
              size="md"
            />
          ) : (
            <span
              aria-hidden
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-input)] bg-(--surface-2)"
            />
          )}

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex min-w-0 items-center gap-1.5">
              <p className="truncate text-sm font-medium text-(--text)">
                {f.name}
              </p>
              {f.isAutoDebit ? (
                <Zap
                  aria-label="Auto-debit"
                  className="h-3 w-3 shrink-0 text-(--muted)"
                />
              ) : null}
            </div>
            <p
              className={cn(
                "truncate text-xs sm:hidden",
                isOverdue ? "text-(--danger)" : "text-(--muted)",
              )}
            >
              {hint}
            </p>
          </div>

          <p className="shrink-0 tabular-nums text-sm font-semibold text-(--text)">
            {formatCurrency(f.amountPaise, currency, locale)}
          </p>

          <p
            className={cn(
              "hidden shrink-0 text-xs sm:inline",
              isOverdue ? "text-(--danger)" : "text-(--muted)",
            )}
          >
            {hint}
          </p>

          {chip ? (
            <span className="hidden shrink-0 rounded-full border border-(--border) px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] text-(--muted) sm:inline">
              {chip}
            </span>
          ) : null}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`More actions for ${f.name}`}
                disabled={busy}
              >
                <MoreVertical className="h-4 w-4" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[12rem]">
              {isOverdue ? (
                <>
                  <DropdownMenuItem onSelect={() => onMarkPaid(f)}>
                    <CheckCircle2
                      className="h-4 w-4 text-(--muted)"
                      aria-hidden
                    />
                    Mark paid
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => onSkip(f)}>
                    <SkipForward
                      className="h-4 w-4 text-(--muted)"
                      aria-hidden
                    />
                    Skip
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              ) : null}
              {isSkipped ? (
                <>
                  <DropdownMenuItem onSelect={() => onUnskip(f)}>
                    <Undo2 className="h-4 w-4 text-(--muted)" aria-hidden />
                    Undo skip
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              ) : null}
              <DropdownMenuItem onSelect={() => onHistory(f)}>
                <History className="h-4 w-4 text-(--muted)" aria-hidden />
                Payment history
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onEdit(f)}>
                <Pencil className="h-4 w-4 text-(--muted)" aria-hidden />
                Edit
              </DropdownMenuItem>
              {f.lastPaidDate && section !== "overdue" ? (
                <DropdownMenuItem onSelect={() => onUnmarkPaid(f)}>
                  <Undo2 className="h-4 w-4 text-(--muted)" aria-hidden />
                  Unmark last payment
                </DropdownMenuItem>
              ) : null}
              {section !== "ended" ? (
                <DropdownMenuItem onSelect={() => onToggleActive(f)}>
                  {f.isActive ? (
                    <Pause className="h-4 w-4 text-(--muted)" aria-hidden />
                  ) : (
                    <Play className="h-4 w-4 text-(--muted)" aria-hidden />
                  )}
                  {f.isActive ? "Pause" : "Resume"}
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => onDelete(f)}
                className="text-(--danger) data-[highlighted]:bg-(--danger)/15 data-[highlighted]:text-(--danger)"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </SwipeRow>
    </li>
  );
}
