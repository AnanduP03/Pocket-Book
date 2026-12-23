"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { FormError, FormField, FormHint } from "@/components/ui/form-field";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { MoneyInput } from "@/features/shared/components/MoneyInput";
import { qk } from "@/lib/query-keys";
import { setBudgetAction } from "../actions";
import type { BudgetEntry, BudgetPeriod } from "../lib/budget";
import { SheetFormFooter } from "@/features/shared/components/SheetFormFooter";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: { id: string; name: string } | null;
  current: BudgetEntry | null;
  /** Shown as a starting point for a new budget. */
  suggestionPaise?: number | undefined;
  currency: string;
  locale: string;
  monthLabel: string;
};

const PERIODS = [
  { value: "month", label: "Monthly" },
  { value: "year", label: "Yearly" },
] as const;

export function BudgetForm(props: Props) {
  // Remount per category so fields start from that budget.
  return props.open && props.category ? (
    <BudgetSheet key={props.category.id} {...props} category={props.category} />
  ) : (
    <Sheet open={false} onOpenChange={props.onOpenChange} />
  );
}

function BudgetSheet({
  open,
  onOpenChange,
  category,
  current,
  suggestionPaise,
  currency,
  locale,
  monthLabel,
}: Props & { category: { id: string; name: string } }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState(current?.amountPaise ?? suggestionPaise ?? 0);
  const [period, setPeriod] = useState<BudgetPeriod>(current?.period ?? "month");
  const [rollover, setRollover] = useState(current?.rollover ?? false);
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();
  const startAmount = current?.amountPaise ?? suggestionPaise ?? 0;
  const dirty =
    amount !== startAmount ||
    period !== (current?.period ?? "month") ||
    rollover !== (current?.rollover ?? false);

  function save(amountPaise: number) {
    setError(undefined);
    startTransition(async () => {
      // A dropped connection makes the action call itself throw; say so
      // here instead of letting it reach the page's error boundary.
      const res = await setBudgetAction({
        categoryId: category.id,
        amountPaise,
        period,
        rollover,
      }).catch(() => null);
      if (!res) {
        setError("Couldn't reach the server. Check your connection and try again.");
        return;
      }
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      toast.success(amountPaise === 0 ? `Budget removed for ${category.name}` : `Budget saved for ${category.name}`);
      onOpenChange(false);
      router.refresh();
      void queryClient.invalidateQueries({ queryKey: qk.dashboard.all });
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent dirty={dirty && !pending}>
        <SheetHeader>
          <SheetTitle>{current ? `${category.name} budget` : `Budget for ${category.name}`}</SheetTitle>
          <SheetDescription>
            Applies from {monthLabel}. Earlier months keep the budget they had.
          </SheetDescription>
        </SheetHeader>

        <form
          noValidate
          className="flex flex-1 flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (amount <= 0) {
              setError("Enter an amount, or remove the budget");
              return;
            }
            save(amount);
          }}
        >
          <FormField>
            <Label>Period</Label>
            <SegmentedControl
              ariaLabel="Budget period"
              options={PERIODS}
              value={period}
              onChange={setPeriod}
              fullWidth
            />
          </FormField>

          <FormField>
            <Label htmlFor="budget-amount">
              {period === "month" ? "Each month" : "For the whole year"}
            </Label>
            <MoneyInput
              id="budget-amount"
              valueMinor={amount}
              onChangeMinor={setAmount}
              currency={currency}
              locale={locale}
              aria-invalid={Boolean(error)}
            />
            {!current && suggestionPaise ? (
              <FormHint>Pre-filled with what you&apos;ve spent here this month.</FormHint>
            ) : null}
          </FormField>

          {period === "month" ? (
            <FormField>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="budget-rollover">Roll over</Label>
                  <p className="text-sm text-(--muted)">
                    Last month&apos;s unspent amount adds to this month, and an overspend comes off it. Unspent money first covers overspending in your other budgets, so only what&apos;s truly left carries.
                  </p>
                </div>
                <Switch
                  checked={rollover}
                  onCheckedChange={setRollover}
                  ariaLabel="Roll over unspent budget"
                />
              </div>
            </FormField>
          ) : null}

          <FormError message={error} />

          <SheetFormFooter
            submitLabel={current ? "Save changes" : "Add budget"}
            pending={pending}
            onCancel={() => onOpenChange(false)}
            destructive={
              current
                ? {
                    label: "Remove budget",
                    confirmTitle: `Remove the ${category.name} budget?`,
                    confirmDescription: "Spending here stops being tracked against a plan from this month. Earlier months keep theirs.",
                    onConfirm: () => save(0),
                  }
                : null
            }
          />
        </form>
      </SheetContent>
    </Sheet>
  );
}
