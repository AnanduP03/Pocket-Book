"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormField } from "@/components/ui/form-field";
import { MoneyInput } from "@/features/shared/components/MoneyInput";
import { DatePicker } from "@/features/shared/components/DatePicker";
import { SheetFormFooter } from "@/features/shared/components/SheetFormFooter";
import {
  updateSavingsGoalsAction,
  type ActionResult,
} from "@/features/settings/actions";
import {
  appendGoalWithEvenShare,
  rebalanceShares,
  redistributeAfterRemoval,
  sharesBalanced,
} from "../lib/goal-shares";
import type { PlainNamedSavingsGoal, PlainSettings } from "@/db/repositories/settings";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The goal to edit, or null to create a new one. */
  goal: PlainNamedSavingsGoal | null;
  /** All goals — the editor rebalances shares across the whole set. */
  allGoals: PlainNamedSavingsGoal[];
  currency: string;
  locale: string;
};

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `g${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function defaultTargetDate(): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear() + 1, d.getUTCMonth(), d.getUTCDate()));
}

function serialize(goals: PlainNamedSavingsGoal[]) {
  return goals.map((g) => ({
    id: g.id,
    name: g.name,
    amountPaise: g.amountPaise,
    targetDate: g.targetDate,
    sharePct: g.sharePct,
  }));
}

function snapshot(goals: PlainNamedSavingsGoal[]): string {
  return JSON.stringify(
    goals.map((g) => ({
      id: g.id,
      name: g.name.trim(),
      amountPaise: g.amountPaise,
      targetDate: new Date(g.targetDate).toISOString(),
      sharePct: Math.round(g.sharePct * 10) / 10,
    })),
  );
}

/**
 * Goal editor for creating and editing a goal. Nothing is saved until Save,
 * like every other form. Editing the sweep share rebalances the other goals
 * to keep the total at 100%. Deleting is available when editing.
 */
export function GoalEditor(props: Props) {
  const { open, onOpenChange, goal } = props;
  const [dirty, setDirty] = useState(false);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent dirty={dirty}>
        {open ? (
          <GoalEditorForm key={goal ? goal.id : "new"} {...props} onDirtyChange={setDirty} />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function GoalEditorForm({
  onOpenChange,
  goal,
  allGoals,
  currency,
  locale,
  onDirtyChange,
}: Props & { onDirtyChange: (dirty: boolean) => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const isNew = goal === null;

  const [seed] = useState(() => {
    if (goal) {
      const goals = allGoals.map((g) => ({ ...g }));
      return { goals, targetId: goal.id, initial: snapshot(goals) };
    }
    const fresh: PlainNamedSavingsGoal = {
      id: newId(),
      name: "",
      amountPaise: 0,
      targetDate: defaultTargetDate(),
      sharePct: 0,
    };
    const goals = appendGoalWithEvenShare(allGoals, fresh);
    return { goals, targetId: fresh.id, initial: snapshot(goals) };
  });
  const [goals, setGoals] = useState<PlainNamedSavingsGoal[]>(seed.goals);
  const { targetId, initial } = seed;

  const target = goals.find((g) => g.id === targetId) ?? null;

  const mutation = useMutation<
    ActionResult<PlainSettings>,
    Error,
    PlainNamedSavingsGoal[]
  >({
    mutationFn: (next) => updateSavingsGoalsAction(serialize(next)),
    onSuccess: (res) => {
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      router.refresh();
    },
    onError: (err) => toast.error(err.message),
  });
  const { mutate } = mutation;

  const targetValid = Boolean(
    target && target.name.trim() && target.amountPaise > 0,
  );

  const changed = snapshot(goals) !== initial;
  const dirty = changed && !mutation.isPending;
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  function handleSave() {
    if (!targetValid || !sharesBalanced(goals)) return;
    if (!changed) {
      onOpenChange(false);
      return;
    }
    mutate(goals, {
      onSuccess: (res) => {
        if (!res.ok) return;
        toast.success(isNew ? `${target?.name.trim() ?? "Goal"} added` : "Goal saved");
        onOpenChange(false);
      },
    });
  }

  function patchTarget(partial: Partial<PlainNamedSavingsGoal>) {
    setGoals((prev) =>
      prev.map((g) => (g.id === targetId ? { ...g, ...partial } : g)),
    );
  }

  function setShare(value: number) {
    setGoals((prev) => {
      const idx = prev.findIndex((g) => g.id === targetId);
      return idx === -1 ? prev : rebalanceShares(prev, idx, value);
    });
  }

  function handleDelete() {
    const next = redistributeAfterRemoval(
      allGoals.filter((g) => g.id !== targetId),
    );
    mutation.mutate(next, {
      onSuccess: (res) => {
        if (!res.ok) {
          toast.error(res.error.message);
          return;
        }
        toast.success("Goal deleted");
        onOpenChange(false);
        // The goal's own page no longer exists; land on Savings.
        if (pathname.startsWith("/savings/goals/")) router.replace("/savings");
        router.refresh();
      },
    });
  }

  if (!target) return null;


  return (
    <>
      <SheetHeader>
        <SheetTitle>{isNew ? "New goal" : "Edit goal"}</SheetTitle>
        <SheetDescription>
          Something you&apos;re saving for, with a target and a date. Its share decides how much of each
          month-end sweep it gets.
        </SheetDescription>
      </SheetHeader>

      <div className="flex flex-col gap-4">
        <FormField>
          <Label htmlFor="goal-name">Name</Label>
          <Input
            id="goal-name"
            value={target.name}
            placeholder="Emergency fund"
            maxLength={40}
            autoFocus={isNew}
            onChange={(e) => patchTarget({ name: e.target.value })}
          />
        </FormField>

        <FormField>
          <Label htmlFor="goal-amount">Target amount</Label>
          <MoneyInput
            id="goal-amount"
            valueMinor={target.amountPaise}
            onChangeMinor={(v) => patchTarget({ amountPaise: v })}
            currency={currency}
            locale={locale}
          />
        </FormField>

        <FormField>
          <Label htmlFor="goal-date">Target date</Label>
          <DatePicker
            id="goal-date"
            value={new Date(target.targetDate)}
            onChange={(d) => {
              if (d) patchTarget({ targetDate: d });
            }}
          />
        </FormField>

        <FormField>
          <div className="flex items-center justify-between">
            <Label htmlFor="goal-share">Sweep share</Label>
            <span className="pb-num text-sm font-semibold text-(--text)">
              {Math.round(target.sharePct)}%
            </span>
          </div>
          <input
            id="goal-share"
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(target.sharePct)}
            onChange={(e) => setShare(Number(e.target.value))}
            className="w-full accent-(--accent)"
            aria-label="Sweep share percent"
          />
          {allGoals.length > (isNew ? 0 : 1) ? (
            <p className="text-xs text-(--muted)">
              The other goals rebalance so shares always total 100%.
            </p>
          ) : (
            <p className="text-xs text-(--muted)">
              This goal receives the full sweep while it&apos;s the only one.
            </p>
          )}
        </FormField>

      </div>

      <SheetFormFooter
        submitLabel={isNew ? "Add goal" : "Save changes"}
        pending={mutation.isPending}
        submitDisabled={!targetValid || !sharesBalanced(goals)}
        onSubmit={handleSave}
        onCancel={() => onOpenChange(false)}
        destructive={
          isNew
            ? null
            : {
                label: "Delete goal",
                confirmTitle: `Delete "${target.name || "this goal"}"?`,
                confirmDescription:
                  "The other goals' sweep shares rebalance to 100%. Money already saved stays in Savings, outside any goal.",
                onConfirm: handleDelete,
              }
        }
      />
    </>
  );
}
