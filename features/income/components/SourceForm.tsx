"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { FormError, FormField, FormHint } from "@/components/ui/form-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MoneyInput } from "@/features/shared/components/MoneyInput";
import { invalidateFor } from "@/lib/query-keys";
import { createIncomeSourceAction, updateIncomeSourceAction, type ActionResult } from "../actions";
import { MonthSelect } from "./MonthSelect";
import type { PlainIncomeSource } from "@/db/repositories/income";
import type { Period } from "../lib/ledger";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currency: string;
  locale: string;
  current: Period;
  /** Edit this source's details; absent to add one. */
  source?: PlainIncomeSource;
};

type Values = {
  name: string;
  amountPaise: number;
  fromPeriod: Period;
  paydayKind: "day" | "last_working_day";
  paydayDay: number;
  paidFor: "same" | "previous";
};

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

function initial(source: PlainIncomeSource | undefined, current: Period): Values {
  return {
    name: source?.name ?? "",
    amountPaise: 0,
    fromPeriod: current,
    paydayKind: source?.paydayKind ?? "last_working_day",
    paydayDay: source?.paydayDay ?? 1,
    paidFor: source?.paidFor ?? "same",
  };
}

export function SourceForm(props: Props) {
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent side="bottom">
        {/* Content unmounts on close, so each open starts from fresh state. */}
        <SourceFormBody {...props} />
      </SheetContent>
    </Sheet>
  );
}

function SourceFormBody({ onOpenChange, currency, locale, current, source }: Props) {
  const editing = Boolean(source);
  const queryClient = useQueryClient();
  const [v, setV] = useState<Values>(() => initial(source, current));
  const [errors, setErrors] = useState<Partial<Record<keyof Values | "root", string>>>({});

  const set = <K extends keyof Values>(k: K, val: Values[K]) => setV((p) => ({ ...p, [k]: val }));

  const mutation = useMutation<ActionResult<PlainIncomeSource>, Error, Values>({
    mutationFn: (vals) => {
      const payday = {
        paydayKind: vals.paydayKind,
        paydayDay: vals.paydayKind === "day" ? vals.paydayDay : null,
        paidFor: vals.paidFor,
      };
      return source
        ? updateIncomeSourceAction(source.id, { name: vals.name, ...payday, note: source.note })
        : createIncomeSourceAction({
            name: vals.name,
            amountPaise: vals.amountPaise,
            fromPeriod: vals.fromPeriod,
            ...payday,
            note: null,
          });
    },
    onSuccess: async (res) => {
      if (!res.ok) {
        const field = (res.error.field ?? "root") as keyof Values | "root";
        setErrors({ [field]: res.error.message });
        return;
      }
      await invalidateFor(queryClient, "income");
      toast.success(editing ? "Income updated" : `${res.data.name} added`);
      onOpenChange(false);
    },
    onError: () => setErrors({ root: "Couldn't save that. Check your connection and try again." }),
  });

  const nameMissing = v.name.trim() === "";
  const amountMissing = !editing && v.amountPaise <= 0;

  return (
    <>
        <SheetHeader>
          <SheetTitle>{editing ? "Edit income" : "Add regular income"}</SheetTitle>
          {editing ? null : (
            <SheetDescription>Money that arrives every month, like a salary or rent.</SheetDescription>
          )}
        </SheetHeader>

        <form
          className="flex flex-col gap-5"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (nameMissing || amountMissing) return;
            mutation.mutate(v);
          }}
        >
          <FormField>
            <Label htmlFor="src-name">Name</Label>
            <Input
              id="src-name"
              value={v.name}
              maxLength={60}
              placeholder="Salary, rent, retainer…"
              autoComplete="off"
              onChange={(e) => set("name", e.target.value)}
            />
            <FormError message={errors.name} />
          </FormField>

          {editing ? null : (
            <>
              <FormField>
                <Label htmlFor="src-amount">Take-home amount</Label>
                <MoneyInput
                  id="src-amount"
                  valueMinor={v.amountPaise}
                  onChangeMinor={(n) => set("amountPaise", n)}
                  currency={currency}
                  locale={locale}
                />
                <FormHint>What lands in your account, after tax and PF.</FormHint>
                <FormError message={errors.amountPaise} />
              </FormField>

              <FormField>
                <Label htmlFor="src-from">First month</Label>
                <MonthSelect
                  id="src-from"
                  value={v.fromPeriod}
                  onChange={(p) => set("fromPeriod", p)}
                  current={current}
                  locale={locale}
                />
                <FormError message={errors.fromPeriod} />
              </FormField>
            </>
          )}

          <FormField>
            <Label id="src-payday-label">Payday</Label>
            <SegmentedControl
              ariaLabel="Payday"
              fullWidth
              value={v.paydayKind}
              onChange={(k) => set("paydayKind", k)}
              options={[
                { value: "last_working_day", label: "Last working day" },
                { value: "day", label: "A set date" },
              ]}
            />
            {v.paydayKind === "day" ? (
              <Select value={String(v.paydayDay)} onValueChange={(d) => set("paydayDay", Number(d))}>
                <SelectTrigger aria-label="Day of the month" className="h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DAYS.map((d) => (
                    <SelectItem key={d} value={String(d)}>
                      {d}
                      {d > 28 ? " (or the month's last day)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <FormHint>Monday to Friday. When a month ends on a weekend, it&rsquo;s the Friday before.</FormHint>
            )}
            <FormError message={errors.paydayDay} />
          </FormField>

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p id="src-arrears" className="text-sm font-medium text-(--text)">
                Arrives early the next month
              </p>
              <p className="text-xs text-(--muted)">
                Counted toward the month it was earned, like December&rsquo;s pay that lands on 2 January.
              </p>
            </div>
            <Switch
              checked={v.paidFor === "previous"}
              onCheckedChange={(on) => set("paidFor", on ? "previous" : "same")}
              ariaLabel="Arrives early the next month"
            />
          </div>

          <FormError message={errors.root} />

          <SheetFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending || nameMissing || amountMissing}>
              {mutation.isPending ? "Saving…" : editing ? "Save changes" : amountMissing ? "Enter an amount" : "Add income"}
            </Button>
          </SheetFooter>
        </form>
    </>
  );
}
