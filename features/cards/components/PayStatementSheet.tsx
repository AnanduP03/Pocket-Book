"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { FormError, FormField, FormHint } from "@/components/ui/form-field";
import { MoneyInput } from "@/features/shared/components/MoneyInput";
import { DatePicker } from "@/features/shared/components/DatePicker";
import { SheetFormFooter } from "@/features/shared/components/SheetFormFooter";
import { formatCurrency } from "@/lib/format/money";
import { markStatementPaidAction, unmarkStatementPaidAction } from "../actions";
import type { StatementView } from "../lib/statement";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cardId: string;
  cardName: string;
  statement: StatementView;
  today: Date;
  currency: string;
  locale: string;
};

/**
 * Mark a statement paid: how much and when. Paying a card settles money
 * already counted as spending, so nothing new is spent here.
 */
export function PayStatementSheet({ open, onOpenChange, cardId, cardName, statement, today, currency, locale }: Props) {
  const router = useRouter();
  const paid = statement.payment;
  const [amount, setAmount] = useState(paid?.amountPaise ?? statement.totalPaise);
  const [paidOn, setPaidOn] = useState<Date>(paid ? new Date(paid.paidOn) : today);
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();
  const fmtDate = (d: Date) =>
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(d));
  const ref = { cardId, closesOn: new Date(statement.closesOn) };

  function run(call: () => Promise<{ ok: boolean; error?: { message: string } } | null>, done: string) {
    setError(undefined);
    startTransition(async () => {
      const res = await call().catch(() => null);
      if (!res) {
        setError("Couldn't reach the server. Check your connection and try again.");
        return;
      }
      if (!res.ok) {
        setError(res.error?.message ?? "Couldn't save that.");
        return;
      }
      toast.success(done);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{paid ? `${cardName} payment` : `Pay ${cardName}`}</SheetTitle>
          <SheetDescription>
            Statement of {fmtDate(statement.closesOn)}: {formatCurrency(statement.totalPaise, currency, locale)}, due{" "}
            {fmtDate(statement.dueOn)}.
          </SheetDescription>
        </SheetHeader>
        <form
          noValidate
          className="flex flex-1 flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => markStatementPaidAction({ ...ref, amountPaise: amount, paidOn }), `${cardName} marked paid`);
          }}
        >
          <FormField>
            <Label htmlFor="pay-amount">Amount paid</Label>
            <MoneyInput id="pay-amount" valueMinor={amount} onChangeMinor={setAmount} currency={currency} locale={locale} />
            <FormHint>Pre-filled with what Pocketbook has on this statement. Change it to what you actually paid.</FormHint>
          </FormField>
          <FormField>
            <Label htmlFor="pay-date">Paid on</Label>
            <DatePicker id="pay-date" value={paidOn} onChange={(d) => setPaidOn(d ?? today)} max={today} />
          </FormField>
          <FormError message={error} />
          <SheetFormFooter
            submitLabel={paid ? "Save changes" : "Mark paid"}
            pending={pending}
            onCancel={() => onOpenChange(false)}
            destructive={
              paid
                ? {
                    label: "Not paid yet",
                    confirmTitle: "Mark this statement unpaid?",
                    confirmDescription: "It goes back to what you owe on cards.",
                    confirmLabel: "Mark unpaid",
                    onConfirm: () => run(() => unmarkStatementPaidAction(ref), `${cardName} marked unpaid`),
                  }
                : null
            }
          />
        </form>
      </SheetContent>
    </Sheet>
  );
}
