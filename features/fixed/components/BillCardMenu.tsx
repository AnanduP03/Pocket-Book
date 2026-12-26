"use client";

import {
  CheckCircle2,
  History,
  IndianRupee,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  SkipForward,
  Trash2,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { PlainFixedExpense } from "@/db/repositories/fixed";

export type BillCardSection =
  | "overdue"
  | "skipped"
  | "upcoming"
  | "paid"
  | "paused"
  | "ended";

export type BillCardActions = {
  onEdit: (f: PlainFixedExpense) => void;
  onHistory: (f: PlainFixedExpense) => void;
  onMarkPaid: (f: PlainFixedExpense) => void;
  onPayOther: (f: PlainFixedExpense) => void;
  onUnmarkPaid: (f: PlainFixedExpense) => void;
  onSkip: (f: PlainFixedExpense) => void;
  onUnskip: (f: PlainFixedExpense) => void;
  onToggleActive: (f: PlainFixedExpense) => void;
  onDelete: (f: PlainFixedExpense) => void;
};

type Props = BillCardActions & {
  fixed: PlainFixedExpense;
  section: BillCardSection;
  busy?: boolean;
};

/**
 * Overflow menu shared by every bill card variant. Keeps the full set of
 * secondary actions (history, edit, unmark, pause/resume, delete) plus the
 * section-specific primaries (mark paid / skip / undo skip) in one place so
 * the prominent and compact cards render identical menus.
 */
export function BillCardMenu({
  fixed: f,
  section,
  busy,
  onEdit,
  onHistory,
  onMarkPaid,
  onPayOther,
  onUnmarkPaid,
  onSkip,
  onUnskip,
  onToggleActive,
  onDelete,
}: Props) {
  const isOverdue = section === "overdue";
  const isSkipped = section === "skipped";

  return (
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
              <CheckCircle2 className="h-4 w-4 text-(--muted)" aria-hidden />
              Mark paid
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onPayOther(f)}>
              <IndianRupee className="h-4 w-4 text-(--muted)" aria-hidden />
              Paid another amount
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onSkip(f)}>
              <SkipForward className="h-4 w-4 text-(--muted)" aria-hidden />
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
            Mark unpaid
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
          className="text-(--danger-text) data-[highlighted]:bg-(--danger)/15 data-[highlighted]:text-(--danger-text)"
        >
          <Trash2 className="h-4 w-4" aria-hidden />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
