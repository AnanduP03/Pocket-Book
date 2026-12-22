"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2, ChevronRight } from "lucide-react";
import { SwipeRow } from "@/components/ui/swipe-row";
import { ConfirmDialog } from "@/features/shared/components/ConfirmDialog";
import { GoalProgress } from "./GoalProgress";
import {
  updateSavingsGoalsAction,
  type ActionResult,
} from "@/features/settings/actions";
import { redistributeAfterRemoval } from "../lib/goal-shares";
import type {
  PlainNamedSavingsGoal,
  PlainSettings,
} from "@/db/repositories/settings";

type Props = {
  goal: PlainNamedSavingsGoal;
  currentPaise: number;
  /** All goals — needed to rebalance shares when this one is deleted. */
  allGoals: PlainNamedSavingsGoal[];
  currency: string;
  locale: string;
};

/**
 * A compact, tappable goal card for the overview: name, progress, share, and
 * target date. Swipe left to delete (with confirmation). Editing happens on the
 * detail screen — no inline inputs here.
 */
export function GoalCard({
  goal,
  currentPaise,
  allGoals,
  currency,
  locale,
}: Props) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);

  const targetLabel = new Date(goal.targetDate).toLocaleDateString(locale, {
    month: "short",
    year: "numeric",
  });

  const del = useMutation<ActionResult<PlainSettings>, Error>({
    mutationFn: () =>
      updateSavingsGoalsAction(
        redistributeAfterRemoval(allGoals.filter((g) => g.id !== goal.id)).map(
          (g) => ({
            id: g.id,
            name: g.name,
            amountPaise: g.amountPaise,
            targetDate: g.targetDate,
            sharePct: g.sharePct,
          }),
        ),
      ),
    onSuccess: (res) => {
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success("Goal deleted");
      router.refresh();
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <>
      <SwipeRow
        className="rounded-card"
        leftAction={{
          visual: {
            label: "Delete",
            icon: <Trash2 className="h-4 w-4" aria-hidden />,
            bgClass: "bg-(--danger)",
            fgClass: "text-(--on-danger)",
          },
          run: () => setConfirming(true),
        }}
      >
        <Link
          href={`/savings/goals/${goal.id}`}
          className="flex flex-col gap-3 rounded-card border border-(--border) bg-(--surface) p-4 transition-colors hover:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
        >
          <div className="flex items-start justify-between gap-3">
            <p className="min-w-0 flex-1 truncate text-sm font-semibold text-(--text)">
              {goal.name}
            </p>
            <span className="flex shrink-0 items-center gap-1 text-xs text-(--muted)">
              {targetLabel}
              <ChevronRight className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <GoalProgress
            currentPaise={currentPaise}
            targetPaise={goal.amountPaise}
            currency={currency}
            locale={locale}
          />
          <p className="text-xs text-(--muted)">
            Share {Math.round(goal.sharePct)}%
          </p>
        </Link>
      </SwipeRow>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Delete "${goal.name}"?`}
        description="The goal is removed and the remaining goals' sweep shares rebalance to 100%. Saved money stays in your reserve."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          setConfirming(false);
          del.mutate();
        }}
      />
    </>
  );
}
