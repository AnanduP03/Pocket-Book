"use client";

import { useState } from "react";
import Link from "next/link";
import {
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useLocalStorageRaw } from "@/lib/hooks/use-local-storage";
import { DEFAULT_TIME_ZONE, todayInTimeZone } from "@/lib/format/date";
import { ExpenseEditor, type ExpenseDraft } from "./ExpenseEditor";
import { useGroups } from "@/features/groups/components/GroupsContext";
import { groupForDay } from "@/features/groups/lib/options";
import { useLogExpense } from "../hooks/use-log-expense";
import { useRecentCategories } from "../lib/use-recent-categories";
import type { PlainCategory } from "@/db/repositories/categories";
import type { PlainQuickPreset } from "@/db/repositories/settings";
import type { CardOption } from "@/features/cards/lib/view";
import { CARD_BY_CATEGORY_KEY, parseCardMemory, rememberedCard } from "../lib/card-memory";

export type QuickLogSheetContentProps = {
  categories: PlainCategory[];
  defaultCurrency: string;
  defaultLocale: string;
  presets?: PlainQuickPreset[] | undefined;
  timeZone?: string | undefined;
  cards?: CardOption[] | undefined;
  onLogged: () => void;
};

const LAST_CATEGORY_KEY = "pocketbook:last-variable-category";

/** Shared with the edit sheet so both are the same size and scroll the same way. */
export const EXPENSE_SHEET_CLASS = "max-h-[92dvh] gap-3 overflow-hidden";

/**
 * Body of the global quick-log sheet, split into its own chunk (loaded by
 * GlobalQuickLog on first open / idle). The fields are the shared
 * ExpenseEditor, the same one used to edit an expense.
 */
export default function QuickLogSheetContent({
  categories,
  defaultCurrency,
  defaultLocale,
  presets,
  timeZone = DEFAULT_TIME_ZONE,
  cards = [],
  onLogged,
}: QuickLogSheetContentProps) {
  const logExpense = useLogExpense(timeZone);
  const groups = useGroups();
  const { recent, recordUse } = useRecentCategories();
  const savedCategory = useLocalStorageRaw(LAST_CATEGORY_KEY);
  const cardMemory = parseCardMemory(useLocalStorageRaw(CARD_BY_CATEGORY_KEY));
  const [dirty, setDirty] = useState(false);

  // Optimistic: record the log and close at once. The hook's toast reports
  // saved (with Undo) / queued offline / failed (with Retry).
  function log(d: ExpenseDraft) {
    logExpense({
      amountPaise: d.amountPaise,
      categoryId: d.categoryId,
      categoryName: categories.find((c) => c.id === d.categoryId)?.name,
      currency: defaultCurrency,
      note: d.note,
      date: d.date,
      tags: d.tags,
      cardId: d.cardId,
      groupId: d.groupId,
    });
    try {
      window.localStorage.setItem(LAST_CATEGORY_KEY, d.categoryId);
    } catch {
      /* ignore */
    }
    recordUse(d.categoryId);
    setDirty(false);
    onLogged();
  }

  return (
    <SheetContent dirty={dirty} className={EXPENSE_SHEET_CLASS} aria-describedby="quick-log-desc">
      <SheetHeader>
        <SheetTitle>Quick log</SheetTitle>
        <SheetDescription id="quick-log-desc">
          Log something you spent.
          {/* A keyboard shortcut means nothing on a phone. */}
          <span className="hidden lg:inline">
            {" "}Press{" "}
            <kbd className="rounded-xs border border-(--border) bg-(--surface-2) px-1 font-mono text-caption">N</kbd> to
            open this from anywhere.
          </span>
        </SheetDescription>
        <Link
          href="/income?add=oneoff"
          onClick={() => onLogged()}
          className="self-start text-sm font-medium text-(--accent-text) underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
        >
          Money came in? Log income
        </Link>
      </SheetHeader>
      <ExpenseEditor
        categories={categories}
        currency={defaultCurrency}
        locale={defaultLocale}
        timeZone={timeZone}
        defaultCategoryIds={[savedCategory, ...recent]}
        presets={presets}
        cards={cards}
        groups={groups}
        onPreset={(p) =>
          log({
            amountPaise: p.amountPaise,
            categoryId: p.categoryId,
            note: null,
            tags: [],
            date: todayInTimeZone(timeZone),
            // A preset is paid the way its category usually is.
            cardId: rememberedCard(cardMemory, p.categoryId, cards.map((c) => c.id)),
            groupId: groupForDay(groups, todayInTimeZone(timeZone)),
          })
        }
        submitLabel="Log expense"
        onSubmit={log}
        onDirtyChange={setDirty}
        onNavigateAway={onLogged}
      />
    </SheetContent>
  );
}

