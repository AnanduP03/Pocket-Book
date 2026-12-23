"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError, FormField, FormHint } from "@/components/ui/form-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MoneyInput } from "@/features/shared/components/MoneyInput";
import { invalidateFor } from "@/lib/query-keys";
import { createIncomeSourceAction, updateIncomeSourceAction, type ActionResult } from "../actions";
import { MonthSelect } from "./MonthSelect";
import type { PlainIncomeSource } from "@/db/repositories/income";
import { paydayFor, shiftPeriod, type PaidFor, type PaydayKind, type Period, type WeekendShift } from "../lib/ledger";
import { monthLabel, shortDate } from "../lib/view-model";
import { SheetFormFooter } from "@/features/shared/components/SheetFormFooter";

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
  paydayKind: PaydayKind;
  paydayDay: number;
  weekendShift: WeekendShift;
  paidFor: PaidFor;
};

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const WORKING_DAYS = Array.from({ length: 23 }, (_, i) => i + 1);

function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
}

function initial(source: PlainIncomeSource | undefined, current: Period): Values {
  return {
    name: source?.name ?? "",
    amountPaise: 0,
    fromPeriod: current,
    paydayKind: source?.paydayKind ?? "last_working_day",
    paydayDay: source?.paydayDay ?? 1,
    weekendShift: source?.weekendShift ?? "none",
    paidFor: source?.paidFor ?? "same",
  };
}

export function SourceForm(props: Props) {
  const [dirty, setDirty] = useState(false);
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent dirty={dirty}>
        {/* Content unmounts on close, so each open starts from fresh state. */}
        <SourceFormBody {...props} onDirtyChange={setDirty} />
      </SheetContent>
    </Sheet>
  );
}

function SourceFormBody({
  onOpenChange,
  currency,
  locale,
  current,
  source,
  onDirtyChange,
}: Props & { onDirtyChange: (dirty: boolean) => void }) {
  const editing = Boolean(source);
  const queryClient = useQueryClient();
  const [start] = useState<Values>(() => initial(source, current));
  const [v, setV] = useState<Values>(start);
  const [errors, setErrors] = useState<Partial<Record<keyof Values | "root", string>>>({});

  const set = <K extends keyof Values>(k: K, val: Values[K]) => setV((p) => ({ ...p, [k]: val }));

  const mutation = useMutation<ActionResult<PlainIncomeSource>, Error, Values>({
    mutationFn: (vals) => {
      const payday = {
        paydayKind: vals.paydayKind,
        paydayDay: vals.paydayKind === "last_working_day" ? null : vals.paydayDay,
        weekendShift: vals.paydayKind === "day" ? vals.weekendShift : ("none" as const),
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

  const dirty = JSON.stringify(v) !== JSON.stringify(start) && !mutation.isPending;
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  const nameMissing = v.name.trim() === "";
  const amountMissing = !editing && v.amountPaise <= 0;

  return (
    <>
        <SheetHeader>
          <SheetTitle>{editing ? "Edit regular income" : "Add regular income"}</SheetTitle>
          <SheetDescription>
            {editing
              ? "The name and payday. To change the amount, use Change amount on its page."
              : "Money that arrives every month, like a salary or rent."}
          </SheetDescription>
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
            <Label id="src-payday-label">When it arrives</Label>
            <SegmentedControl
              ariaLabel="When it arrives"
              fullWidth
              value={v.paydayKind}
              onChange={(k) => {
                set("paydayKind", k);
                if (k === "working_day" && v.paydayDay > 23) set("paydayDay", 1);
              }}
              options={[
                { value: "day", label: "A set date" },
                { value: "working_day", label: "Nth working day" },
                { value: "last_working_day", label: "Last working day" },
              ]}
            />
            {v.paydayKind === "day" ? (
              <div className="grid grid-cols-2 gap-2">
                <Select value={String(v.paydayDay)} onValueChange={(d) => set("paydayDay", Number(d))}>
                  <SelectTrigger aria-label="Day of the month" className="h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DAYS.map((d) => (
                      <SelectItem key={d} value={String(d)}>
                        {ordinal(d)}
                        {d > 28 ? " (or the last day)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={v.weekendShift} onValueChange={(w) => set("weekendShift", w as WeekendShift)}>
                  <SelectTrigger aria-label="If it falls on a weekend" className="h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Even on a weekend</SelectItem>
                    <SelectItem value="before">If weekend, Friday before</SelectItem>
                    <SelectItem value="after">If weekend, Monday after</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : v.paydayKind === "working_day" ? (
              <Select value={String(v.paydayDay)} onValueChange={(d) => set("paydayDay", Number(d))}>
                <SelectTrigger aria-label="Which working day" className="h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WORKING_DAYS.map((d) => (
                    <SelectItem key={d} value={String(d)}>
                      {ordinal(d)} working day
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <FormHint>Monday to Friday. When a month ends on a weekend, it&rsquo;s the Friday before.</FormHint>
            )}
            <FormError message={errors.paydayDay} />
          </FormField>

          <FormField>
            <Label id="src-paidfor-label">It&rsquo;s pay for</Label>
            <SegmentedControl
              ariaLabel="It's pay for"
              fullWidth
              value={v.paidFor}
              onChange={(k) => set("paidFor", k)}
              options={[
                { value: "previous", label: "Month before" },
                { value: "same", label: "Same month" },
                { value: "next", label: "Month after" },
              ]}
            />
            <FormHint>{paydayPreview(v, current, locale)}</FormHint>
          </FormField>

          <FormError message={errors.root} />

          <SheetFormFooter
            submitLabel={editing ? "Save changes" : amountMissing ? "Enter an amount" : "Add income"}
            pending={mutation.isPending}
            submitDisabled={nameMissing || amountMissing}
            onCancel={() => onOpenChange(false)}
          />
        </form>
    </>
  );
}

/** "January's pay arrives Thu, 31 Dec." for the next two months. */
function paydayPreview(v: Values, current: Period, locale: string): string {
  const rule = {
    paydayKind: v.paydayKind,
    paydayDay: v.paydayKind === "last_working_day" ? null : v.paydayDay,
    weekendShift: v.weekendShift,
    paidFor: v.paidFor,
  };
  return [current, shiftPeriod(current, 1)]
    .map((p) => `${monthLabel(p, locale, false)}’s pay arrives ${shortDate(paydayFor(rule, p), locale)}.`)
    .join(" ");
}
