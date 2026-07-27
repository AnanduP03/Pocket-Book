"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { FormError, FormField } from "@/components/ui/form-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MoneyInput } from "@/features/shared/components/MoneyInput";
import { DatePicker } from "@/features/shared/components/DatePicker";
import { receivableInputSchema, type ReceivableInput } from "../schema";
import { COUNTERPARTY_LABEL, TYPE_LABELS, TYPE_OPTIONS } from "../lib/labels";
import {
  createReceivableAction,
  updateReceivableAction,
  type ActionResult,
} from "../actions";
import type { PlainReceivable } from "@/db/repositories/receivables";
import { todayUtc } from "@/lib/format/date";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultCurrency: string;
  defaultLocale: string;
  receivable?: PlainReceivable;
};

function defaultsFor(
  receivable: PlainReceivable | undefined,
  defaultCurrency: string,
): ReceivableInput {
  if (receivable) {
    return {
      type: receivable.type,
      counterparty: receivable.counterparty,
      purpose: receivable.purpose,
      principalPaise: receivable.principalPaise,
      currency: receivable.currency,
      dateOut: new Date(receivable.dateOut),
      expectedReturnDate: receivable.expectedReturnDate
        ? new Date(receivable.expectedReturnDate)
        : null,
      note: receivable.note,
    };
  }
  return {
    type: "loan",
    counterparty: "",
    purpose: null,
    principalPaise: 0,
    currency: defaultCurrency,
    dateOut: todayUtc(),
    expectedReturnDate: null,
    note: null,
  };
}

const nullableText = {
  setValueAs: (v: unknown) => {
    if (typeof v !== "string") return null;
    const t = v.trim();
    return t === "" ? null : t;
  },
};

export function ReceivableForm({
  open,
  onOpenChange,
  defaultCurrency,
  defaultLocale,
  receivable,
}: Props) {
  const editing = Boolean(receivable);
  const queryClient = useQueryClient();

  const form = useForm<ReceivableInput>({
    resolver: zodResolver(receivableInputSchema),
    defaultValues: defaultsFor(receivable, defaultCurrency),
    values: defaultsFor(receivable, defaultCurrency),
  });

  const type = form.watch("type");

  const mutation = useMutation<ActionResult<PlainReceivable>, Error, ReceivableInput>({
    mutationFn: (values) =>
      editing && receivable
        ? updateReceivableAction(receivable.id, values)
        : createReceivableAction(values),
    onSuccess: async (res) => {
      if (!res.ok) {
        if (res.error.field) {
          form.setError(res.error.field as keyof ReceivableInput, {
            message: res.error.message,
          });
        } else {
          form.setError("root", { message: res.error.message });
        }
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["receivables"] });
      await queryClient.invalidateQueries({ queryKey: ["receivables-recovered"] });
      toast.success(editing ? "Receivable updated" : "Receivable added");
      onOpenChange(false);
      form.reset();
    },
    onError: (err) => form.setError("root", { message: err.message }),
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{editing ? "Edit receivable" : "New receivable"}</SheetTitle>
        </SheetHeader>

        <form
          onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
          className="flex flex-1 flex-col gap-5"
          noValidate
        >
          <FormField>
            <Label htmlFor="receivable-type">Type</Label>
            <Controller
              name="type"
              control={form.control}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="receivable-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TYPE_OPTIONS.map((t) => (
                      <SelectItem key={t} value={t}>
                        {TYPE_LABELS[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FormField>

          <FormField>
            <Label htmlFor="receivable-counterparty">
              {COUNTERPARTY_LABEL[type]}
            </Label>
            <Input
              id="receivable-counterparty"
              placeholder="e.g. John, Green Villa landlord…"
              {...form.register("counterparty")}
            />
            <FormError message={form.formState.errors.counterparty?.message} />
          </FormField>

          <FormField>
            <Label htmlFor="receivable-purpose">What&apos;s it for (optional)</Label>
            <Input
              id="receivable-purpose"
              placeholder="Rent deposit, trip split…"
              {...form.register("purpose", nullableText)}
            />
          </FormField>

          <FormField>
            <Label htmlFor="receivable-amount">Amount</Label>
            <Controller
              name="principalPaise"
              control={form.control}
              render={({ field }) => (
                <MoneyInput
                  id="receivable-amount"
                  valueMinor={field.value}
                  onChangeMinor={field.onChange}
                  currency={defaultCurrency}
                  locale={defaultLocale}
                  aria-invalid={Boolean(form.formState.errors.principalPaise)}
                />
              )}
            />
            <FormError message={form.formState.errors.principalPaise?.message} />
          </FormField>

          <FormField>
            <Label htmlFor="receivable-dateout">Date out</Label>
            <Controller
              name="dateOut"
              control={form.control}
              render={({ field }) => (
                <DatePicker
                  id="receivable-dateout"
                  value={field.value ?? null}
                  onChange={(d) => field.onChange(d ?? new Date())}
                  ariaInvalid={Boolean(form.formState.errors.dateOut)}
                />
              )}
            />
            <FormError message={form.formState.errors.dateOut?.message} />
          </FormField>

          <FormField>
            <Label htmlFor="receivable-return">Expected return (optional)</Label>
            <Controller
              name="expectedReturnDate"
              control={form.control}
              render={({ field }) => (
                <DatePicker
                  id="receivable-return"
                  value={field.value ?? null}
                  onChange={(d) => field.onChange(d)}
                  ariaInvalid={Boolean(form.formState.errors.expectedReturnDate)}
                />
              )}
            />
            <FormError message={form.formState.errors.expectedReturnDate?.message} />
          </FormField>

          <FormField>
            <Label htmlFor="receivable-note">Note</Label>
            <Input
              id="receivable-note"
              placeholder="Anything to remember…"
              {...form.register("note", nullableText)}
            />
          </FormField>

          <FormError message={form.formState.errors.root?.message} />

          <SheetFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending
                ? "Saving…"
                : editing
                  ? "Save changes"
                  : "Add receivable"}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
