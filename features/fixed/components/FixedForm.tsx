"use client";

import { useState, type ReactNode } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, CreditCard, Layers, Repeat, SlidersHorizontal, Zap } from "lucide-react";
import { useCards } from "@/features/cards/components/CardsContext";
import { GroupPills } from "@/features/groups/components/GroupPills";
import { useGroups } from "@/features/groups/components/GroupsContext";
import { pickableGroups } from "@/features/groups/lib/options";
import { invalidateFor } from "@/lib/query-keys";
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
import { Switch } from "@/components/ui/switch";
import { FormError, FormField } from "@/components/ui/form-field";
import { MoneyInput } from "@/features/shared/components/MoneyInput";
import { DatePicker } from "@/features/shared/components/DatePicker";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { cn } from "@/lib/utils";
import { SheetFormFooter } from "@/features/shared/components/SheetFormFooter";
import { Collapse } from "@/components/ui/collapse";
import { IntervalPicker } from "./IntervalPicker";
import { frequencyLabel } from "../lib/frequency";
import { fixedInputSchema, type FixedInput } from "../schema";
import {
  createFixedAction,
  updateFixedAction,
  type ActionResult,
} from "../actions";
import type { PlainCategory } from "@/db/repositories/categories";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import { formatDate, todayUtc } from "@/lib/format/date";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: PlainCategory[];
  defaultCurrency: string;
  defaultLocale: string;
  fixed?: PlainFixedExpense;
  /** The user's day: a new bill starts today in their zone. */
  today?: Date | undefined;
};

function defaultsFor(
  categories: PlainCategory[],
  fixed: PlainFixedExpense | undefined,
  today: Date = todayUtc(),
): FixedInput {
  if (fixed) {
    return {
      name: fixed.name,
      amountPaise: fixed.amountPaise,
      categoryId: fixed.categoryId,
      isActive: fixed.isActive,
      isAutoDebit: fixed.isAutoDebit,
      startDate: new Date(fixed.startDate),
      intervalValue: fixed.intervalValue,
      intervalUnit: fixed.intervalUnit,
      endDate: fixed.endDate ? new Date(fixed.endDate) : null,
      note: fixed.note,
      cardId: fixed.cardId ?? null,
      groupId: fixed.groupId ?? null,
    };
  }
  const firstCategoryId = categories.find((c) => c.type === "Fixed")?.id ?? "";
  return {
    name: "",
    amountPaise: 0,
    categoryId: firstCategoryId,
    isActive: true,
    isAutoDebit: false,
    startDate: today,
    intervalValue: 1,
    intervalUnit: "month",
    endDate: null,
    note: null,
    cardId: null,
    groupId: null,
  };
}

/**
 * Add / edit a bill. Leads with the amount, then name and category; the
 * schedule and the rarely-used end date / note sit behind summary rows so
 * the sheet asks for three things up front instead of nine.
 */
export function FixedForm({
  open,
  onOpenChange,
  categories,
  defaultCurrency,
  defaultLocale,
  fixed,
  today,
}: Props) {
  const editing = Boolean(fixed);
  const queryClient = useQueryClient();
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const form = useForm<FixedInput>({
    resolver: zodResolver(fixedInputSchema),
    defaultValues: defaultsFor(categories, fixed, today),
    values: defaultsFor(categories, fixed, today),
  });

  const cards = useCards();
  const [isAutoDebit, intervalUnit, intervalValue, startDate, endDate, note, cardId, groupId] =
    useWatch({
      control: form.control,
      name: [
        "isAutoDebit",
        "intervalUnit",
        "intervalValue",
        "startDate",
        "endDate",
        "note",
        "cardId",
        "groupId",
      ],
    });
  const groupChoices = pickableGroups(useGroups(), groupId);
  // A card removed since still shows on a bill that was charged to it.
  const cardChoices = [
    ...cards,
    ...(cardId && !cards.some((c) => c.id === cardId) ? [{ id: cardId, name: "Removed card" }] : []),
  ];

  const errors = form.formState.errors;
  // A validation error inside a folded section opens it.
  const showRepeat =
    repeatOpen ||
    Boolean(errors.startDate || errors.intervalValue || errors.intervalUnit);
  const showMore = moreOpen || Boolean(errors.endDate || errors.note);

  const mutation = useMutation<ActionResult<PlainFixedExpense>, Error, FixedInput>({
    mutationFn: (values) =>
      editing && fixed
        ? updateFixedAction(fixed.id, values)
        : createFixedAction(values),
    onSuccess: async (res) => {
      if (!res.ok) {
        if (res.error.field) {
          form.setError(res.error.field as keyof FixedInput, {
            message: res.error.message,
          });
        } else {
          form.setError("root", { message: res.error.message });
        }
        return;
      }
      await invalidateFor(queryClient, "fixed");
      toast.success(editing ? "Bill updated" : "Bill added");
      onOpenChange(false);
      form.reset();
      setRepeatOpen(false);
      setMoreOpen(false);
    },
    onError: (err) => form.setError("root", { message: err.message }),
  });

  const fixedCategories = categories.filter((c) => c.type === "Fixed");

  const repeatSummary = `${frequencyLabel(intervalUnit, intervalValue)}, from ${
    startDate ? formatDate(new Date(startDate), defaultLocale) : "today"
  }`;
  const moreSummary =
    [
      endDate ? `Ends ${formatDate(new Date(endDate), defaultLocale)}` : null,
      note ? "Note" : null,
    ]
      .filter(Boolean)
      .join(" · ") || "Optional";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent dirty={form.formState.isDirty && !mutation.isPending}>
        <SheetHeader>
          <SheetTitle>{editing ? "Edit bill" : "New bill"}</SheetTitle>
          <SheetDescription>
            {editing
              ? "Payments you've already recorded don't change."
              : "Money you've promised to pay on a schedule, like rent or a subscription."}
          </SheetDescription>
        </SheetHeader>

        <form
          onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
          className="flex flex-1 flex-col gap-4"
          noValidate
        >
          <FormField>
            <Label htmlFor="fixed-amount" className="sr-only">
              Amount
            </Label>
            <Controller
              name="amountPaise"
              control={form.control}
              render={({ field }) => (
                <MoneyInput
                  id="fixed-amount"
                  variant="hero"
                  valueMinor={field.value}
                  onChangeMinor={field.onChange}
                  currency={defaultCurrency}
                  locale={defaultLocale}
                  aria-invalid={Boolean(errors.amountPaise)}
                />
              )}
            />
            <FormError message={errors.amountPaise?.message} />
          </FormField>

          <FormField>
            <Label htmlFor="fixed-name" className="sr-only">
              Name
            </Label>
            <Input
              id="fixed-name"
              autoFocus={!editing}
              placeholder="Name: Rent, Netflix, EMI…"
              {...form.register("name")}
              aria-invalid={Boolean(errors.name)}
            />
            <FormError message={errors.name?.message} />
          </FormField>

          <FormField>
            <Label id="fixed-category-label" className="sr-only">
              Category
            </Label>
            <Controller
              name="categoryId"
              control={form.control}
              render={({ field }) => (
                <div
                  role="radiogroup"
                  aria-labelledby="fixed-category-label"
                  className="-mx-6 flex gap-1.5 overflow-x-auto px-6 py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {fixedCategories.map((c) => {
                    const selected = field.value === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => field.onChange(c.id)}
                        className={cn(
                          "inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)",
                          selected
                            ? "border-(--text) bg-(--text) text-(--bg)"
                            : "border-(--border) bg-(--surface) text-(--muted) hover:text-(--text)",
                        )}
                      >
                        <CategoryIcon name={c.icon} color={c.color} size="sm" />
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              )}
            />
            <FormError message={errors.categoryId?.message} />
          </FormField>

          <div className="overflow-hidden rounded-card border border-(--border) bg-(--surface) divide-y divide-(--border)">
            <SettingsRow
              icon={<Repeat className="h-4 w-4" aria-hidden />}
              label="Repeats"
              value={repeatSummary}
              open={showRepeat}
              onToggle={() => setRepeatOpen((o) => !o)}
            >
              <Controller
                name="intervalValue"
                control={form.control}
                render={({ field: valField }) => (
                  <Controller
                    name="intervalUnit"
                    control={form.control}
                    render={({ field: unitField }) => (
                      <IntervalPicker
                        intervalValue={valField.value}
                        intervalUnit={unitField.value}
                        onIntervalValueChange={valField.onChange}
                        onIntervalUnitChange={unitField.onChange}
                      />
                    )}
                  />
                )}
              />
              <FormField className="mt-3">
                <Label htmlFor="fixed-start">First due on</Label>
                <Controller
                  name="startDate"
                  control={form.control}
                  render={({ field }) => (
                    <DatePicker
                      id="fixed-start"
                      value={field.value ?? null}
                      onChange={(d) => field.onChange(d ?? new Date())}
                      ariaInvalid={Boolean(errors.startDate)}
                    />
                  )}
                />
                <FormError message={errors.startDate?.message} />
              </FormField>
            </SettingsRow>

            <div className="flex min-h-14 items-center gap-3 px-4 py-2">
              <Zap className="h-4 w-4 shrink-0 text-(--muted)" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-(--text)">Auto-debit</p>
                <p className="text-xs text-(--muted)">
                  Counts as paid on its due date
                </p>
              </div>
              <Switch
                checked={isAutoDebit}
                onCheckedChange={(v) =>
                  form.setValue("isAutoDebit", v, { shouldDirty: true })
                }
                ariaLabel="Auto-debit"
              />
            </div>

            {cardChoices.length > 0 ? (
              <div className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-center gap-3">
                  <CreditCard className="h-4 w-4 shrink-0 text-(--muted)" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-(--text)">Charged to</p>
                    <p className="text-xs text-(--muted)">
                      A card bill is added to that card&apos;s statement on its due date
                    </p>
                  </div>
                </div>
                <div role="radiogroup" aria-label="Charged to" className="flex flex-wrap gap-1.5 pl-7">
                  {[{ id: null, name: "Bank account" }, ...cardChoices].map((c) => {
                    const on = (cardId ?? null) === c.id;
                    return (
                      <button
                        key={c.id ?? "bank"}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => {
                          form.setValue("cardId", c.id, { shouldDirty: true });
                          // A card pays it on the due date, like an auto-debit.
                          if (c.id) form.setValue("isAutoDebit", true, { shouldDirty: true });
                        }}
                        className={cn(
                          "inline-flex min-h-11 items-center rounded-full border px-3 text-sm font-medium transition-colors active:scale-[0.97]",
                          on
                            ? "border-(--accent) bg-(--accent)/30 text-(--text)"
                            : "border-(--border) bg-(--surface-2)/40 text-(--muted)",
                        )}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {groupChoices.length > 0 ? (
              <div className="flex flex-col gap-2 px-4 py-3">
                <div className="flex items-center gap-3">
                  <Layers className="h-4 w-4 shrink-0 text-(--muted)" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-(--text)">Group</p>
                    <p className="text-xs text-(--muted)">
                      Payments from now on count in it. Earlier ones stay as they are.
                    </p>
                  </div>
                </div>
                <div className="pl-7">
                  <GroupPills
                    groups={groupChoices}
                    value={groupId ?? null}
                    onChange={(id) => form.setValue("groupId", id, { shouldDirty: true })}
                    wrap
                  />
                </div>
              </div>
            ) : null}

            <SettingsRow
              icon={<SlidersHorizontal className="h-4 w-4" aria-hidden />}
              label="End date and note"
              value={moreSummary}
              open={showMore}
              onToggle={() => setMoreOpen((o) => !o)}
            >
              <FormField>
                <Label htmlFor="fixed-end">Ends on</Label>
                <Controller
                  name="endDate"
                  control={form.control}
                  render={({ field }) => (
                    <DatePicker
                      id="fixed-end"
                      value={field.value}
                      onChange={(d) => field.onChange(d)}
                      ariaInvalid={Boolean(errors.endDate)}
                    />
                  )}
                />
                <FormError message={errors.endDate?.message} />
              </FormField>
              <FormField className="mt-3">
                <Label htmlFor="fixed-note">Note</Label>
                <Input
                  id="fixed-note"
                  placeholder="Account, due-date quirks…"
                  {...form.register("note", {
                    setValueAs: (v: unknown) => {
                      if (typeof v !== "string") return null;
                      const trimmed = v.trim();
                      return trimmed === "" ? null : trimmed;
                    },
                  })}
                />
              </FormField>
            </SettingsRow>
          </div>

          <FormError message={errors.root?.message} />

          <SheetFormFooter
            submitLabel={editing ? "Save changes" : "Add bill"}
            pending={mutation.isPending}
            onCancel={() => onOpenChange(false)}
          />
        </form>
      </SheetContent>
    </Sheet>
  );
}

function SettingsRow({
  icon,
  label,
  value,
  open,
  onToggle,
  children,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)"
      >
        <span className="shrink-0 text-(--muted)">{icon}</span>
        <span className="flex-1 text-sm text-(--text)">{label}</span>
        <span className="truncate text-sm text-(--muted)">{value}</span>
        <ChevronRight
          aria-hidden
          className={cn(
            "h-4 w-4 shrink-0 text-(--muted) transition-transform duration-200 motion-reduce:transition-none",
            open && "rotate-90",
          )}
        />
      </button>
      <Collapse open={open}>
        <div className="px-4 pb-4">{children}</div>
      </Collapse>
    </div>
  );
}
