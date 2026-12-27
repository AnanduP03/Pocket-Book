"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invalidateFor } from "@/lib/query-keys";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { updateVariableAction, type ActionResult } from "../actions";
import { ExpenseEditor, type ExpenseDraft } from "./ExpenseEditor";
import { EXPENSE_SHEET_CLASS } from "./QuickLogSheetContent";
import type { PlainCategory } from "@/db/repositories/categories";
import type { PlainVariable } from "@/db/repositories/variable";
import { DEFAULT_TIME_ZONE } from "@/lib/format/date";
import { useCards } from "@/features/cards/components/CardsContext";
import { useGroups } from "@/features/groups/components/GroupsContext";
import { noteGroupUse } from "@/features/groups/lib/use-recent-groups";

/** What the sheet needs of an expense (a group's page has no more). */
export type EditableExpense = Omit<PlainVariable, "createdAt" | "updatedAt">;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: PlainCategory[];
  defaultCurrency: string;
  defaultLocale: string;
  /** The expense to edit. New expenses are logged from Quick log. */
  expense: EditableExpense | undefined;
  /** Recent expenses, for tag suggestions. */
  recentForPrediction?: { tags: string[] }[];
  /** Settings time zone: "today" is the user's date. */
  timeZone?: string | undefined;
};

/**
 * Edit an expense. The fields are the same ExpenseEditor Quick log uses,
 * so changing an expense works exactly like logging one.
 */
export function VariableForm({
  open,
  onOpenChange,
  categories,
  defaultCurrency,
  defaultLocale,
  expense,
  recentForPrediction,
  timeZone = DEFAULT_TIME_ZONE,
}: Props) {
  const queryClient = useQueryClient();
  const cards = useCards();
  const groups = useGroups();
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | undefined>();
  // Keep showing the expense while the sheet animates closed.
  const [shown, setShown] = useState(expense);
  if (expense && expense !== shown) setShown(expense);

  // Tags people actually use, most frequent first.
  const tagSuggestions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const v of recentForPrediction ?? []) {
      for (const t of v.tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([t]) => t);
  }, [recentForPrediction]);

  const mutation = useMutation<ActionResult<PlainVariable>, Error, ExpenseDraft>({
    mutationFn: (d) =>
      updateVariableAction(shown!.id, {
        date: d.date,
        amountPaise: d.amountPaise,
        currency: shown!.currency,
        categoryId: d.categoryId,
        note: d.note,
        tags: d.tags,
        cardId: d.cardId,
        groupId: d.groupId,
      }),
    onSuccess: async (res, d) => {
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      if (d.groupId !== (shown?.groupId ?? null)) noteGroupUse(d.groupId);
      await invalidateFor(queryClient, "variable");
      toast.success("Expense updated");
      setDirty(false);
      onOpenChange(false);
    },
    onError: () => setError("Couldn't save that. Check your connection and try again."),
  });

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (!o) setError(undefined);
        onOpenChange(o);
      }}
    >
      <SheetContent dirty={dirty} className={EXPENSE_SHEET_CLASS}>
        <SheetHeader>
          <SheetTitle>Edit expense</SheetTitle>
          <SheetDescription className="sr-only">Change what you spent, when, or where it goes.</SheetDescription>
        </SheetHeader>
        {shown ? (
          <ExpenseEditor
            key={shown.id}
            categories={categories}
            currency={shown.currency || defaultCurrency}
            locale={defaultLocale}
            timeZone={timeZone}
            initial={{
              amountPaise: shown.amountPaise,
              date: new Date(shown.date),
              categoryId: shown.categoryId,
              note: shown.note,
              tags: [...(shown.tags ?? [])],
              cardId: shown.cardId ?? null,
              groupId: shown.groupId ?? null,
            }}
            cards={cards}
            groups={groups}
            tagSuggestions={tagSuggestions}
            submitLabel="Save changes"
            pending={mutation.isPending}
            error={error}
            onSubmit={(d) => {
              setError(undefined);
              mutation.mutate(d);
            }}
            onDirtyChange={setDirty}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
