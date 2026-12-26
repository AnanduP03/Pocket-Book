"use client";

import { useState, useTransition } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { FormError, FormField, FormHint } from "@/components/ui/form-field";
import { MoneyInput } from "@/features/shared/components/MoneyInput";
import { SheetFormFooter } from "@/features/shared/components/SheetFormFooter";
import { formatCurrency } from "@/lib/format/money";
import { toDateInputValue } from "@/lib/format/date";
import { invalidateFor } from "@/lib/query-keys";
import { deletePaymentAction, markPaidAction, recordMissedPaymentAction } from "../actions";

export type RecordPaymentTarget = {
  fixedExpenseId: string;
  name: string;
  /** What the bill usually costs; the starting amount. */
  amountPaise: number;
  /** The earlier cycle being recorded, or null for the one due now. */
  missedCycleStart: Date | null;
  cardName: string | null;
};

type Props = {
  target: RecordPaymentTarget;
  onOpenChange: (open: boolean) => void;
  currency: string;
  locale: string;
};

/**
 * Record one bill payment with the amount that was really paid. A missed
 * payment is dated on its due date, so the sheet says which month's total
 * goes up. Mount it per target: the amount starts from the bill's.
 */
export function RecordPaymentSheet({ target, onOpenChange, currency, locale }: Props) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState(target.amountPaise);
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();
  const { fixedExpenseId: id, missedCycleStart } = target;
  const due = missedCycleStart ? new Date(missedCycleStart) : null;
  const fmt = (d: Date, o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...o, timeZone: "UTC" }).format(d);
  const dueLabel = due ? fmt(due, { day: "numeric", month: "long", year: "numeric" }) : null;

  function save() {
    if (amount <= 0) {
      setError("Enter an amount above zero");
      return;
    }
    setError(undefined);
    startTransition(async () => {
      const res = await (due
        ? recordMissedPaymentAction(id, toDateInputValue(due), amount)
        : markPaidAction(id, amount)
      ).catch(() => null);
      if (!res) {
        setError("Couldn't reach the server. Check your connection and try again.");
        return;
      }
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      // Undo removes this exact payment, not simply the latest one.
      const paymentId = res.data.payment.id;
      toast.success("Payment recorded", {
        action: {
          label: "Undo",
          onClick: async () => {
            const r = await deletePaymentAction(paymentId, id).catch(() => null);
            if (!r?.ok) toast.error(r?.error.message ?? "Couldn't undo");
            await invalidateFor(queryClient, "fixed");
          },
        },
      });
      onOpenChange(false);
      await invalidateFor(queryClient, "fixed");
    });
  }

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent dirty={amount !== target.amountPaise && !pending}>
        <SheetHeader>
          <SheetTitle>{target.name}</SheetTitle>
          <SheetDescription>
            {dueLabel
              ? `This was due on ${dueLabel}. Enter what you paid.`
              : "Enter what you paid this time. The bill's usual amount stays the same."}
          </SheetDescription>
        </SheetHeader>
        <form
          noValidate
          className="flex flex-1 flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <FormField>
            <Label htmlFor="paid-amount">Amount paid</Label>
            <MoneyInput
              id="paid-amount"
              valueMinor={amount}
              onChangeMinor={setAmount}
              currency={currency}
              locale={locale}
            />
            {due ? (
              <FormHint>
                {`This adds ${formatCurrency(amount, currency, locale)} to ${fmt(due, { month: "long", year: "numeric" })}.`}
                {target.cardName
                  ? ` It also goes on the ${target.cardName} bill that covers ${dueLabel}.`
                  : ""}
              </FormHint>
            ) : null}
          </FormField>
          <FormError message={error} />
          <SheetFormFooter
            submitLabel="Record payment"
            pending={pending}
            onCancel={() => onOpenChange(false)}
          />
        </form>
      </SheetContent>
    </Sheet>
  );
}
