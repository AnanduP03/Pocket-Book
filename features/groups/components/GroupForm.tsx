"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { FormError, FormField, FormHint } from "@/components/ui/form-field";
import { DatePicker } from "@/features/shared/components/DatePicker";
import { MoneyInput } from "@/features/shared/components/MoneyInput";
import { SheetFormFooter } from "@/features/shared/components/SheetFormFooter";
import { invalidateFor } from "@/lib/query-keys";
import type { PlainGroup } from "@/db/repositories/groups";
import { createGroupAction, deleteGroupAction, updateGroupAction } from "../actions";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The group being edited; omitted to add one. */
  group?: PlainGroup | undefined;
  currency: string;
  locale: string;
};

const asDate = (d: Date | null | undefined) => (d ? new Date(d) : null);

/** Add or edit a group. Only the name is needed. */
export function GroupForm({ open, onOpenChange, group, currency, locale }: Props) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const initial = {
    name: group?.name ?? "",
    startDate: asDate(group?.startDate),
    endDate: asDate(group?.endDate),
    plannedPaise: group?.plannedPaise ?? 0,
    countsInBudgets: group?.countsInBudgets ?? true,
  };
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<{ message: string; field?: string | undefined } | undefined>();
  const [pending, startTransition] = useTransition();
  const set = (patch: Partial<typeof draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setError(undefined);
  };
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  function save() {
    setError(undefined);
    startTransition(async () => {
      const input = { ...draft, name: draft.name.trim(), plannedPaise: draft.plannedPaise > 0 ? draft.plannedPaise : null };
      const res = await (group ? updateGroupAction(group.id, input) : createGroupAction(input)).catch(() => null);
      if (!res) return setError({ message: "Couldn't reach the server. Check your connection and try again." });
      if (!res.ok) return setError(res.error);
      toast.success(group ? "Group saved" : `${res.data.name} added`);
      // Budgets shown on Spending can change with the budget switch.
      void invalidateFor(queryClient, "variable");
      onOpenChange(false);
      if (group) router.refresh();
      else router.push(`/groups/${res.data.id}`);
    });
  }

  function remove() {
    if (!group) return;
    startTransition(async () => {
      const res = await deleteGroupAction(group.id).catch(() => null);
      if (!res) return setError({ message: "Couldn't reach the server. Check your connection and try again." });
      if (!res.ok) return setError(res.error);
      toast.success(`${group.name} deleted. Its expenses are still in Spending.`);
      void invalidateFor(queryClient, "variable", "fixed");
      onOpenChange(false);
      router.replace("/groups");
    });
  }

  const invalid = (field: string) => error?.field === field;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent dirty={dirty && !pending}>
        <SheetHeader>
          <SheetTitle>{group ? `Edit ${group.name}` : "New group"}</SheetTitle>
          <SheetDescription>
            A trip, the bike, a new flat: anything you want one total for, whatever the categories.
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
            <Label htmlFor="group-name">Name</Label>
            <Input
              id="group-name"
              value={draft.name}
              maxLength={40}
              autoComplete="off"
              placeholder="Like Kashmir trip or Bike"
              onChange={(e) => set({ name: e.target.value })}
              aria-invalid={invalid("name")}
            />
          </FormField>

          <FormField>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor="group-start">First day (optional)</Label>
                <DatePicker
                  id="group-start"
                  value={draft.startDate}
                  onChange={(startDate) => set({ startDate })}
                  ariaInvalid={invalid("startDate")}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor="group-end">Last day (optional)</Label>
                <DatePicker
                  id="group-end"
                  value={draft.endDate}
                  onChange={(endDate) => set({ endDate })}
                  ariaInvalid={invalid("endDate")}
                  {...(draft.startDate ? { min: draft.startDate } : {})}
                />
              </div>
            </div>
            <FormHint>
              Between these days, new expenses start in this group. Leave them empty for something ongoing.
            </FormHint>
          </FormField>

          <FormField>
            <Label htmlFor="group-plan">Planned amount (optional)</Label>
            <MoneyInput
              id="group-plan"
              valueMinor={draft.plannedPaise}
              onChangeMinor={(plannedPaise) => set({ plannedPaise })}
              currency={currency}
              locale={locale}
              aria-invalid={invalid("plannedPaise")}
            />
          </FormField>

          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-(--text)">Count in budgets</p>
              <p className="text-xs text-(--muted)">
                Turn this off to keep this spending out of your category budgets, past months too. It still lowers free cash.
              </p>
            </div>
            <Switch
              checked={draft.countsInBudgets}
              onCheckedChange={(countsInBudgets) => set({ countsInBudgets })}
              ariaLabel="Count in budgets"
            />
          </div>

          <FormError message={error?.message} />
          <SheetFormFooter
            submitLabel={group ? "Save changes" : "Add group"}
            pending={pending}
            onCancel={() => onOpenChange(false)}
            destructive={
              group
                ? {
                    label: "Delete group",
                    confirmTitle: `Delete ${group.name}?`,
                    confirmDescription:
                      "Its expenses and bill payments stay where they are, just without a group. This can't be undone.",
                    confirmLabel: "Delete",
                    onConfirm: remove,
                  }
                : null
            }
          />
        </form>
      </SheetContent>
    </Sheet>
  );
}
