"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { sweepErrorReaction } from "@/features/savings/lib/sweep-errors";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  HandCoins,
  Zap,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Confetti } from "@/components/ui/confetti";
import { confirmAutoDebitAction } from "@/features/fixed/actions";
import {
  coverMonthShortfallAction,
  sweepMonthSurplusAction,
  type SweepAllocation,
} from "@/features/savings/actions";
import { SplitSweepDialog } from "@/features/savings/components/SplitSweepDialog";
import { formatCurrency } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import type { PlainNamedSavingsGoal } from "@/db/repositories/settings";
import type { FixedStatusCounts } from "../queries";
import type { PendingSweep, ShortfallHint } from "../queries";

type Props = {
  currency: string;
  locale: string;
  statusCounts: FixedStatusCounts;
  overdueFixedPaise: number;
  /** Earlier payments never recorded: ask before last month is swept. */
  missedPayments: { count: number; totalPaise: number };
  pendingSweep: PendingSweep | null;
  shortfallHint: ShortfallHint | null;
  autoDebitNeedsConfirm: PlainFixedExpense[];
  savingsGoals: PlainNamedSavingsGoal[];
  /** Per-goal balances ("" key = unallocated) — feeds the sweep
   *  dialog so already-funded goals can default-skip. */
  savingsBalanceByGoal: Record<string, number>;
};

type Tone = "danger" | "bills" | "success" | "warning";

/** Icon chip colours per kind. Tones map to the money vocabulary: bills use
 *  the Promised colour, savings the Free colour. */
const toneClasses: Record<Tone, string> = {
  danger: "bg-(--danger)/20 text-(--danger-text)",
  warning: "bg-(--warning)/20 text-(--warning-text)",
  bills: "bg-(--series-fixed)/20 text-(--series-fixed)",
  success: "bg-(--series-free)/20 text-(--series-free)",
};

export function ActionInboxCard({
  currency,
  locale,
  statusCounts,
  overdueFixedPaise,
  missedPayments,
  pendingSweep,
  shortfallHint,
  autoDebitNeedsConfirm,
  savingsGoals,
  savingsBalanceByGoal,
}: Props) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [sweepDialogOpen, setSweepDialogOpen] = useState(false);
  const [celebrate, setCelebrate] = useState<number>(0);

  async function handleSweepError(error: { code: string; message: string }) {
    const reaction = sweepErrorReaction(error);
    if (reaction.tone === "info") toast.info(reaction.message);
    else toast.error(reaction.message);
    if (reaction.dismiss) setSweepDialogOpen(false);
    if (reaction.refresh || reaction.dismiss) {
      await queryClient.invalidateQueries({ queryKey: ["savings"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      router.refresh();
    }
  }

  const sweepMutation = useMutation({
    mutationFn: (allocations: SweepAllocation[] | null) =>
      pendingSweep
        ? sweepMonthSurplusAction(pendingSweep, allocations ?? undefined)
        : Promise.resolve({
            ok: false as const,
            error: { code: "MISSING", message: "No sweep" },
          }),
    onSuccess: async (res) => {
      if (!res.ok) {
        await handleSweepError(res.error);
        return;
      }
      toast.success("Swept to Savings");
      setSweepDialogOpen(false);
      setCelebrate((n) => n + 1);
      await queryClient.invalidateQueries({ queryKey: ["savings"] });
      await queryClient.invalidateQueries({
        queryKey: ["dashboard", "charts"],
      });
    },
  });

  const coverMutation = useMutation({
    mutationFn: () =>
      shortfallHint
        ? coverMonthShortfallAction(shortfallHint.coverablePaise)
        : Promise.resolve({
            ok: false as const,
            error: { code: "MISSING", message: "No shortfall" },
          }),
    onSuccess: async (res) => {
      if (!res.ok) {
        await handleSweepError(res.error);
        return;
      }
      toast.success("Covered from Savings");
      await queryClient.invalidateQueries({ queryKey: ["savings"] });
    },
  });

  const autoDebitMutation = useMutation({
    mutationFn: confirmAutoDebitAction,
    onSuccess: async (res) => {
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(
        `Confirmed ${res.data.confirmed} auto-debit${res.data.confirmed === 1 ? "" : "s"}`,
      );
      await queryClient.invalidateQueries({ queryKey: ["fixed"] });
    },
  });

  type Item = {
    key: string;
    tone: Tone;
    icon: typeof AlertTriangle;
    title: string;
    detail: string;
    action: React.ReactNode;
  };

  const items: Item[] = [];

  if (statusCounts.overdue > 0) {
    items.push({
      key: "overdue",
      tone: "danger",
      icon: AlertTriangle,
      title: `${statusCounts.overdue} ${statusCounts.overdue === 1 ? "bill" : "bills"} due now`,
      detail: `${formatCurrency(overdueFixedPaise, currency, locale)} to pay`,
      action: (
        <Button asChild size="sm" variant="outline">
          <Link href="/fixed">
            Review <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </Button>
      ),
    });
  }

  if (autoDebitNeedsConfirm.length > 0) {
    const total = autoDebitNeedsConfirm.reduce((s, f) => s + f.amountPaise, 0);
    items.push({
      key: "autodebit",
      tone: "bills",
      icon: Zap,
      title: `${autoDebitNeedsConfirm.length} auto-debit${autoDebitNeedsConfirm.length === 1 ? "" : "s"}`,
      detail: `${formatCurrency(total, currency, locale)} to confirm`,
      action: (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={autoDebitMutation.isPending}
          onClick={() =>
            autoDebitMutation.mutate(autoDebitNeedsConfirm.map((f) => f.id))
          }
        >
          {autoDebitMutation.isPending ? "Confirming…" : "Confirm all"}
        </Button>
      ),
    });
  }

  if (missedPayments.count > 0) {
    items.push({
      key: "missed",
      tone: "warning",
      icon: CalendarClock,
      title: `${missedPayments.count} ${missedPayments.count === 1 ? "payment" : "payments"} not recorded`,
      detail: `${formatCurrency(missedPayments.totalPaise, currency, locale)} from earlier due dates`,
      action: (
        <Button asChild size="sm" variant="outline">
          <Link href="/fixed">
            Review <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </Button>
      ),
    });
  }

  if (shortfallHint) {
    const fullCover =
      shortfallHint.coverablePaise >= shortfallHint.shortfallPaise;
    items.push({
      key: "cover",
      tone: "warning",
      icon: HandCoins,
      // A projection, not money already gone: say so, or it reads as
      // contradicting the positive Free cash above it.
      title: `${formatCurrency(shortfallHint.shortfallPaise, currency, locale)} short by month end`,
      detail: fullCover
        ? "At today's pace · savings can cover it"
        : `At today's pace · savings can cover ${formatCurrency(shortfallHint.coverablePaise, currency, locale)}`,
      action: (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={coverMutation.isPending}
          onClick={() => coverMutation.mutate()}
        >
          {coverMutation.isPending ? "Covering…" : "Cover"}
        </Button>
      ),
    });
  }

  if (pendingSweep) {
    items.push({
      key: "sweep",
      tone: "success",
      icon: CalendarCheck,
      title: `${pendingSweep.monthLabel} surplus`,
      detail: `+${formatCurrency(pendingSweep.surplusPaise, currency, locale)} can move to Savings`,
      action: (
        <Button
          type="button"
          size="sm"
          disabled={sweepMutation.isPending}
          onClick={() => setSweepDialogOpen(true)}
        >
          {sweepMutation.isPending ? "Sweeping…" : "Sweep"}
        </Button>
      ),
    });
  }

  if (items.length === 0) return null;

  return (
    <section aria-label="Needs you" className="flex flex-col gap-2">
      <Confetti trigger={celebrate} />
      <h2 className="px-1 font-medium eyebrow text-(--muted)">
        Needs you &middot; {items.length}
      </h2>
      <Card padding="none" className="overflow-hidden">
        <ul className="divide-y divide-(--border)">
          {items.map((it) => {
            const Icon = it.icon;
            return (
              <li key={it.key} className="flex items-center gap-3 px-4 py-3">
                <span
                  aria-hidden
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-tile",
                    toneClasses[it.tone],
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  {/* Wrap, never truncate: these are the amounts that need
                      acting on. */}
                  <p className="text-sm font-medium text-pretty text-(--text)">
                    {it.title}
                  </p>
                  <p className="pb-num text-xs text-pretty text-(--muted)">
                    {it.detail}
                  </p>
                </div>
                <div className="shrink-0">{it.action}</div>
              </li>
            );
          })}
        </ul>
      </Card>

      {pendingSweep ? (
        <SplitSweepDialog
          open={sweepDialogOpen}
          onOpenChange={setSweepDialogOpen}
          goals={savingsGoals}
          balanceByGoal={savingsBalanceByGoal}
          surplusPaise={pendingSweep.surplusPaise}
          monthLabel={pendingSweep.monthLabel}
          currency={currency}
          locale={locale}
          pending={sweepMutation.isPending}
          onConfirm={(allocations) => sweepMutation.mutate(allocations)}
        />
      ) : null}
    </section>
  );
}
