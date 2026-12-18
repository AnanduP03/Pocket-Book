"use client";

import { CheckCircle2, Pencil, SkipForward, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { cn } from "@/lib/utils";
import { BillCard } from "./BillCard";
import { BillCardMenu, type BillCardActions } from "./BillCardMenu";
import { cycleBoundsAt, nextRenewalDate, ruleOf } from "../lib/billing";
import { frequencyLabel } from "../lib/frequency";
import { relativeDue, type RelativeDueTone } from "../lib/relative-due";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import type { PlainCategory } from "@/db/repositories/categories";

type Section = "overdue" | "upcoming" | "skipped";

type Props = BillCardActions & {
  fixed: PlainFixedExpense;
  category: PlainCategory | undefined;
  section: Section;
  currency: string;
  locale: string;
  busy?: boolean;
  now?: Date;
};

const TONE_CLASS: Record<RelativeDueTone, string> = {
  overdue: "text-(--danger-fg)",
  due: "font-medium text-(--text)",
  upcoming: "text-(--muted)",
};

/**
 * High-emphasis card for bills that still need attention — those due /
 * unpaid this cycle (overdue), not-yet-started (upcoming), and skipped.
 * Leads with a relative due time and recurrence, exposes Mark Paid / Edit
 * as inline quick actions, and wires iOS swipe gestures.
 */
export function UpcomingBillCard({
  fixed: f,
  category,
  section,
  currency,
  locale,
  busy = false,
  now = new Date(),
  ...actions
}: Props) {
  const rule = ruleOf(f);
  const freq = frequencyLabel(f.intervalUnit, f.intervalValue);

  // The meaningful date differs by section: an overdue bill's due date is
  // the current (unpaid) cycle's start; an upcoming bill's is its next
  // renewal. Skipped bills show a plain caption instead.
  const meta = (() => {
    if (section === "skipped") {
      return (
        <MetaLine tone="upcoming" label="Skipped this cycle" freq={freq} />
      );
    }
    const ref =
      section === "overdue"
        ? (cycleBoundsAt(rule, now)?.start ?? now)
        : nextRenewalDate(rule, now);
    if (!ref) return <MetaLine tone="upcoming" label="Upcoming" freq={freq} />;
    const { label, tone } = relativeDue(ref, now, locale);
    return <MetaLine tone={tone} label={label} freq={freq} />;
  })();

  const footer = (() => {
    if (section === "overdue") {
      return (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => actions.onMarkPaid(f)}
            disabled={busy}
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
            Mark paid
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => actions.onEdit(f)}
            disabled={busy}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            Edit
          </Button>
        </div>
      );
    }
    if (section === "skipped") {
      return (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => actions.onUnskip(f)}
            disabled={busy}
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden />
            Undo skip
          </Button>
        </div>
      );
    }
    return null;
  })();

  const swipeDisabled = busy || !f.isActive;
  const swipe =
    section === "overdue"
      ? {
          disabled: swipeDisabled,
          rightAction: {
            visual: {
              label: "Mark paid",
              icon: <CheckCircle2 className="h-4 w-4" aria-hidden />,
              bgClass: "bg-(--success)/40",
            },
            run: () => actions.onMarkPaid(f),
          },
          leftAction: {
            visual: {
              label: "Skip",
              icon: <SkipForward className="h-4 w-4" aria-hidden />,
              bgClass: "bg-(--warning)/40",
            },
            run: () => actions.onSkip(f),
          },
        }
      : section === "skipped"
        ? {
            disabled: swipeDisabled,
            rightAction: {
              visual: {
                label: "Undo skip",
                icon: <Undo2 className="h-4 w-4" aria-hidden />,
                bgClass: "bg-(--accent)/40",
              },
              run: () => actions.onUnskip(f),
            },
          }
        : undefined;

  return (
    <BillCard
      icon={
        category ? (
          <CategoryIcon name={category.icon} color={category.color} size="md" />
        ) : (
          <span
            aria-hidden
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-input)] bg-(--surface-2)"
          />
        )
      }
      name={f.name}
      isAutoDebit={f.isAutoDebit}
      amountPaise={f.amountPaise}
      currency={currency}
      locale={locale}
      meta={meta}
      footer={footer}
      accent={section === "overdue"}
      menu={
        <BillCardMenu fixed={f} section={section} busy={busy} {...actions} />
      }
      {...(swipe ? { swipe } : {})}
    />
  );
}

function MetaLine({
  tone,
  label,
  freq,
}: {
  tone: RelativeDueTone;
  label: string;
  freq: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 text-xs">
      <span className={cn("truncate", TONE_CLASS[tone])}>{label}</span>
      <span aria-hidden className="text-(--muted)">
        ·
      </span>
      <span className="text-(--muted)">{freq}</span>
    </div>
  );
}
