"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { FormError, FormField, FormHint } from "@/components/ui/form-field";
import { MoneyInput } from "@/features/shared/components/MoneyInput";
import { SheetFormFooter } from "@/features/shared/components/SheetFormFooter";
import { formatCurrency } from "@/lib/format/money";
import { setBillAmountAction } from "../actions";
import type { StatementView } from "../lib/statement";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cardId: string;
  cardName: string;
  statement: StatementView;
  currency: string;
  locale: string;
};

/**
 * What the bank's bill says. It replaces the logged total for what's owed
 * and reminders; it never counts as spending.
 */
export function BillAmountSheet({ open, onOpenChange, cardId, cardName, statement, currency, locale }: Props) {
  const router = useRouter();
  const start = statement.totalPaise;
  const [amount, setAmount] = useState(start);
  const [error, setError] = useState<string | undefined>();
  const [pending, startTransition] = useTransition();
  const money = (p: number) => formatCurrency(p, currency, locale);
  const fmtDate = (d: Date) =>
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(d));
  const logged = statement.loggedPaise;
  const missing = amount - logged;

  function save(billedPaise: number | null, done: string) {
    setError(undefined);
    startTransition(async () => {
      const res = await setBillAmountAction({ cardId, closesOn: new Date(statement.closesOn), billedPaise }).catch(() => null);
      if (!res) {
        setError("Couldn't reach the server. Check your connection and try again.");
        return;
      }
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      toast.success(done);
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent dirty={amount !== start && !pending}>
        <SheetHeader>
          <SheetTitle>{cardName} bill</SheetTitle>
          <SheetDescription>
            Bill of {fmtDate(statement.closesOn)}, due {fmtDate(statement.dueOn)}. Enter the total from your bank.
          </SheetDescription>
        </SheetHeader>
        <form
          noValidate
          className="flex flex-1 flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            save(amount, amount === 0 ? "Nothing to pay on this bill" : "Bill amount saved");
          }}
        >
          <FormField>
            <Label htmlFor="bill-amount">Bill amount</Label>
            <MoneyInput id="bill-amount" valueMinor={amount} onChangeMinor={setAmount} currency={currency} locale={locale} />
            <FormHint>
              {logged > 0 ? `${money(logged)} of spending is logged on this card for this bill. ` : "Leave it at 0 if there's nothing to pay. "}
              {missing > 0
                ? `The other ${money(missing)} won't count as spending unless you log it.`
                : "This only sets what you owe. It doesn't add spending."}
            </FormHint>
          </FormField>
          <FormError message={error} />
          <SheetFormFooter
            submitLabel="Save amount"
            pending={pending}
            onCancel={() => onOpenChange(false)}
            destructive={
              statement.billedPaise !== null
                ? {
                    label: "Clear amount",
                    confirmTitle: "Clear this bill amount?",
                    confirmDescription:
                      logged > 0
                        ? `The bill goes back to the ${money(logged)} you've logged.`
                        : "The bill goes back to having no amount.",
                    confirmLabel: "Clear",
                    onConfirm: () => save(null, "Bill amount cleared"),
                  }
                : null
            }
          />
        </form>
      </SheetContent>
    </Sheet>
  );
}
