"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Chip } from "@/components/ui/chip";
import { Switch } from "@/components/ui/switch";
import { FormError, FormField } from "@/components/ui/form-field";
import { MoneyInput } from "@/features/shared/components/MoneyInput";
import { DatePicker } from "@/features/shared/components/DatePicker";
import { invalidateFor } from "@/lib/query-keys";
import { todayUtc } from "@/lib/format/date";
import { createReceivableAction, updateReceivableAction, type ActionResult } from "../actions";
import { TYPE_LABELS, TYPE_OPTIONS, type RType } from "../lib/labels";
import type { PlainReceivable } from "@/db/repositories/receivables";
import { SheetFormFooter } from "@/features/shared/components/SheetFormFooter";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultCurrency: string;
  defaultLocale: string;
  receivable?: PlainReceivable;
};

type Due = "none" | "week" | "month" | "date";

const DAY = 86_400_000;

function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * DAY);
}

function addMonth(d: Date): Date {
  const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
  const last = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth(), Math.min(d.getUTCDate(), last)));
}

export function ReceivableForm(props: Props) {
  const [dirty, setDirty] = useState(false);
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent dirty={dirty}>
        {/* Content unmounts on close, so each open starts from fresh state. */}
        <FormBody {...props} onDirtyChange={setDirty} />
      </SheetContent>
    </Sheet>
  );
}

function FormBody({
  onOpenChange,
  defaultCurrency,
  defaultLocale,
  receivable,
  onDirtyChange,
}: Props & { onDirtyChange: (dirty: boolean) => void }) {
  const editing = Boolean(receivable);
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState(receivable?.principalPaise ?? 0);
  const [who, setWho] = useState(receivable?.counterparty ?? "");
  const [type, setType] = useState<RType>(receivable?.type ?? "loan");
  const [purpose, setPurpose] = useState(receivable?.purpose ?? "");
  const [dateOut, setDateOut] = useState<Date>(receivable ? new Date(receivable.dateOut) : todayUtc());
  const [due, setDue] = useState<Due>(receivable?.expectedReturnDate ? "date" : "none");
  const [dueDate, setDueDate] = useState<Date | null>(
    receivable?.expectedReturnDate ? new Date(receivable.expectedReturnDate) : null,
  );
  // New items count by default; existing ones keep what they had.
  const [counts, setCounts] = useState(receivable ? receivable.countsInFreeCash : true);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const expectedReturnDate =
    due === "none" ? null : due === "week" ? addDays(dateOut, 7) : due === "month" ? addMonth(dateOut) : dueDate;

  const mutation = useMutation<ActionResult<PlainReceivable>, Error>({
    mutationFn: () => {
      const payload = {
        type,
        counterparty: who.trim(),
        purpose: purpose.trim() || null,
        principalPaise: amount,
        currency: receivable?.currency ?? defaultCurrency,
        dateOut,
        expectedReturnDate,
        note: receivable?.note ?? null,
        countsInFreeCash: counts,
      };
      return receivable ? updateReceivableAction(receivable.id, payload) : createReceivableAction(payload);
    },
    onSuccess: async (res) => {
      if (!res.ok) {
        setErrors({ [res.error.field ?? "root"]: res.error.message });
        if (res.error.code === "SYNC_FAILED") await invalidateFor(queryClient, "receivables");
        return;
      }
      await invalidateFor(queryClient, "receivables");
      toast.success(editing ? "Changes saved" : `Added ${res.data.counterparty}`);
      onOpenChange(false);
    },
    onError: () => setErrors({ root: "Couldn't save that. Check your connection and try again." }),
  });

  const snapshot = JSON.stringify([amount, who, type, purpose, dateOut, due, dueDate, counts]);
  const [start] = useState(snapshot);
  const dirty = snapshot !== start && !mutation.isPending;
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  const missing = amount <= 0 ? "Enter an amount" : who.trim() === "" ? "Add who has it" : due === "date" && !dueDate ? "Pick a date" : null;

  return (
    <>
      <SheetHeader>
        <SheetTitle>{editing ? "Edit money owed" : "Add money owed to you"}</SheetTitle>
        <SheetDescription>A loan, a deposit or anything you paid that should come back.</SheetDescription>
      </SheetHeader>

      <form
        className="flex flex-col gap-5"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!missing) mutation.mutate();
        }}
      >
        <FormField>
          <Label htmlFor="rcv-amount">Amount</Label>
          <MoneyInput
            id="rcv-amount"
            valueMinor={amount}
            onChangeMinor={setAmount}
            currency={receivable?.currency ?? defaultCurrency}
            locale={defaultLocale}
          />
          <FormError message={errors.principalPaise} />
        </FormField>

        <FormField>
          <Label htmlFor="rcv-who">Who has it</Label>
          <Input
            id="rcv-who"
            value={who}
            maxLength={80}
            autoComplete="off"
            placeholder="A friend, your landlord, your employer…"
            onChange={(e) => setWho(e.target.value)}
          />
          <FormError message={errors.counterparty} />
        </FormField>

        <FormField>
          <Label id="rcv-type">What it is</Label>
          <div role="radiogroup" aria-labelledby="rcv-type" className="flex flex-wrap gap-2">
            {TYPE_OPTIONS.map((t) => (
              <Chip key={t} role="radio" aria-checked={type === t} selected={type === t} onClick={() => setType(t)}>
                {TYPE_LABELS[t]}
              </Chip>
            ))}
          </div>
        </FormField>

        <FormField>
          <Label htmlFor="rcv-purpose">What for (optional)</Label>
          <Input
            id="rcv-purpose"
            value={purpose}
            maxLength={140}
            placeholder="Flat deposit, Goa trip, hospital bill…"
            onChange={(e) => setPurpose(e.target.value)}
          />
        </FormField>

        <FormField>
          <Label htmlFor="rcv-out">Date it went out</Label>
          <DatePicker id="rcv-out" value={dateOut} onChange={(d) => setDateOut(d ?? todayUtc())} />
        </FormField>

        <FormField>
          <Label id="rcv-due">Expect it back</Label>
          <div role="radiogroup" aria-labelledby="rcv-due" className="flex flex-wrap gap-2">
            {(
              [
                ["none", "No date"],
                ["week", "In a week"],
                ["month", "In a month"],
                ["date", "Pick a date"],
              ] as const
            ).map(([k, label]) => (
              <Chip key={k} role="radio" aria-checked={due === k} selected={due === k} onClick={() => setDue(k)}>
                {label}
              </Chip>
            ))}
          </div>
          {due === "date" ? (
            <DatePicker id="rcv-due-date" value={dueDate} onChange={setDueDate} min={dateOut} />
          ) : null}
          <FormError message={errors.expectedReturnDate} />
        </FormField>

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-(--text)">Count it in free cash</p>
            <p className="text-xs text-(--muted)">
              Lowers free cash in the month it went out and adds it back when it returns. Turn off if
              you&rsquo;ve already logged it as spending.
            </p>
          </div>
          <Switch checked={counts} onCheckedChange={setCounts} ariaLabel="Count it in free cash" />
        </div>

        <FormError message={errors.root} />

        <SheetFormFooter
          submitLabel={missing ?? (editing ? "Save changes" : "Add money owed")}
          pending={mutation.isPending}
          submitDisabled={missing !== null}
          onCancel={() => onOpenChange(false)}
        />
      </form>
    </>
  );
}
