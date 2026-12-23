"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Chip } from "@/components/ui/chip";
import { FormError, FormField } from "@/components/ui/form-field";
import { MoneyInput } from "@/features/shared/components/MoneyInput";
import { DatePicker } from "@/features/shared/components/DatePicker";
import { invalidateFor } from "@/lib/query-keys";
import { todayUtc } from "@/lib/format/date";
import {
  createOneOffAction,
  deleteIncomeReceiptAction,
  updateOneOffAction,
  type ActionResult,
} from "../actions";
import { ONE_OFF_LABELS, ONE_OFF_ORDER } from "../lib/labels";
import type { OneOffKind } from "@/db/models/IncomeReceipt";
import type { PlainIncomeReceipt } from "@/db/repositories/income";
import { SheetFormFooter } from "@/features/shared/components/SheetFormFooter";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currency: string;
  locale: string;
  /** Edit this one-off; absent to log a new one. */
  receipt?: PlainIncomeReceipt;
};

type Values = { kind: OneOffKind; amountPaise: number; receivedDate: Date; note: string };

function initial(r: PlainIncomeReceipt | undefined): Values {
  return {
    kind: r?.kind ?? "bonus",
    amountPaise: r?.amountPaise ?? 0,
    receivedDate: r?.receivedDate ? new Date(r.receivedDate) : todayUtc(),
    note: r?.note ?? "",
  };
}

export function OneOffForm(props: Props) {
  const [dirty, setDirty] = useState(false);
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent dirty={dirty}>
        {/* Content unmounts on close, so each open starts from fresh state. */}
        <OneOffFormBody {...props} onDirtyChange={setDirty} />
      </SheetContent>
    </Sheet>
  );
}

function OneOffFormBody({
  onOpenChange,
  currency,
  locale,
  receipt,
  onDirtyChange,
}: Props & { onDirtyChange: (dirty: boolean) => void }) {
  const editing = Boolean(receipt);
  const queryClient = useQueryClient();
  const [start] = useState<Values>(() => initial(receipt));
  const [v, setV] = useState<Values>(start);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // One key per opening: a retried submit can't log the money twice.
  const [requestId] = useState(() => crypto.randomUUID());

  const save = useMutation<ActionResult<PlainIncomeReceipt>, Error, Values>({
    mutationFn: (vals) => {
      const payload = {
        kind: vals.kind,
        amountPaise: vals.amountPaise,
        receivedDate: vals.receivedDate,
        note: vals.note.trim() || null,
      };
      return receipt
        ? updateOneOffAction(receipt.id, payload)
        : createOneOffAction({ ...payload, requestId });
    },
    onSuccess: async (res) => {
      if (!res.ok) {
        setErrors({ [res.error.field ?? "root"]: res.error.message });
        return;
      }
      await invalidateFor(queryClient, "income");
      toast.success(editing ? "Extra money updated" : `${ONE_OFF_LABELS[res.data.kind ?? "other"]} added`);
      onOpenChange(false);
    },
    onError: () => setErrors({ root: "Couldn't save that. Check your connection and try again." }),
  });

  const remove = useMutation({
    mutationFn: () => deleteIncomeReceiptAction(receipt!.id),
    onSuccess: async (res) => {
      if (!res.ok) {
        setErrors({ root: res.error.message });
        return;
      }
      await invalidateFor(queryClient, "income");
      const r = receipt!;
      onOpenChange(false);
      toast("Deleted", {
        action: {
          label: "Undo",
          onClick: async () => {
            const back = await createOneOffAction({
              kind: r.kind ?? "other",
              amountPaise: r.amountPaise,
              receivedDate: r.receivedDate,
              note: r.note,
            });
            if (back.ok) await invalidateFor(queryClient, "income");
            else toast.error("Couldn't restore it");
          },
        },
      });
    },
  });

  const busy = save.isPending || remove.isPending;
  const dirty = JSON.stringify(v) !== JSON.stringify(start) && !busy;
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  return (
    <>
        <SheetHeader>
          <SheetTitle>{editing ? "Edit extra money" : "Add extra money"}</SheetTitle>
          <SheetDescription>Money that doesn&rsquo;t come every month, like a bonus or a refund.</SheetDescription>
        </SheetHeader>

        <form
          className="flex flex-col gap-5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (v.amountPaise > 0) save.mutate(v);
          }}
        >
          <FormField>
            <Label id="oneoff-kind">What kind</Label>
            <div role="radiogroup" aria-labelledby="oneoff-kind" className="flex flex-wrap gap-2">
              {ONE_OFF_ORDER.map((k) => (
                <Chip
                  key={k}
                  role="radio"
                  aria-checked={v.kind === k}
                  selected={v.kind === k}
                  onClick={() => setV((p) => ({ ...p, kind: k }))}
                >
                  {ONE_OFF_LABELS[k]}
                </Chip>
              ))}
            </div>
          </FormField>

          <FormField>
            <Label htmlFor="oneoff-amount">Amount</Label>
            <MoneyInput
              id="oneoff-amount"
              valueMinor={v.amountPaise}
              onChangeMinor={(n) => setV((p) => ({ ...p, amountPaise: n }))}
              currency={currency}
              locale={locale}
            />
            <FormError message={errors.amountPaise} />
          </FormField>

          <FormField>
            <Label htmlFor="oneoff-date">Date it arrived</Label>
            <DatePicker
              id="oneoff-date"
              value={v.receivedDate}
              onChange={(d) => setV((p) => ({ ...p, receivedDate: d ?? todayUtc() }))}
            />
            <FormError message={errors.receivedDate} />
          </FormField>

          <FormField>
            <Label htmlFor="oneoff-note">Note (optional)</Label>
            <Input
              id="oneoff-note"
              value={v.note}
              maxLength={280}
              placeholder="Diwali bonus, logo project…"
              onChange={(e) => setV((p) => ({ ...p, note: e.target.value }))}
            />
          </FormField>

          <FormError message={errors.root} />

          <SheetFormFooter
            submitLabel={v.amountPaise <= 0 ? "Enter an amount" : editing ? "Save changes" : "Add extra money"}
            pending={save.isPending}
            submitDisabled={busy || v.amountPaise <= 0}
            onCancel={() => onOpenChange(false)}
            destructive={
              editing
                ? {
                    label: "Delete",
                    disabled: busy,
                    confirmTitle: "Delete this money?",
                    confirmDescription: "It comes off that month's income. You can undo right after.",
                    onConfirm: () => remove.mutate(),
                  }
                : null
            }
          />
        </form>
    </>
  );
}
