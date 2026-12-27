"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
import { noteGroupUse } from "@/features/groups/lib/use-recent-groups";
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
  // On a group's own page, what's logged goes in that group.
  const pathname = usePathname() ?? "";
  const pageGroupId = groups.find((g) => !g.finished && pathname === `/groups/${g.id}`)?.id ?? null;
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
      groupName: groups.find((g) => g.id === d.groupId)?.name,
    });
    noteGroupUse(d.groupId);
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
        {/* Clear of the close button on the right. */}
        <div className="flex items-center justify-between gap-3 pr-8">
          <SheetTitle>Quick log</SheetTitle>
          {/* Gone once something is typed: it sits by the close button and
              would throw the expense away without asking. */}
          {dirty ? null : (
            <Link
              href="/income?add=oneoff"
              onClick={() => onLogged()}
              className="-my-3 inline-flex min-h-11 items-center px-2 text-sm font-medium text-(--accent-text) underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
            >
              Log income
            </Link>
          )}
        </div>
        {/* A keyboard shortcut means nothing on a phone. */}
        <SheetDescription id="quick-log-desc" className="hidden lg:block">
          Press{" "}
          <kbd className="rounded-xs border border-(--border) bg-(--surface-2) px-1 font-mono text-caption">N</kbd> to
          open this from anywhere.
        </SheetDescription>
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
        pageGroupId={pageGroupId}
        onPreset={(p) =>
          log({
            amountPaise: p.amountPaise,
            categoryId: p.categoryId,
            note: null,
            tags: [],
            date: todayInTimeZone(timeZone),
            // A preset is paid the way its category usually is.
            cardId: rememberedCard(cardMemory, p.categoryId, cards.map((c) => c.id)),
            groupId: pageGroupId ?? groupForDay(groups, todayInTimeZone(timeZone)),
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

