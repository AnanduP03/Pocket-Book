"use client";

import type { ReactNode } from "react";
import { Check, X } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { cn } from "@/lib/utils";

type SheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  /** Live result count for the footer button ("Show 23 purchases"). */
  resultLabel: string;
  onReset: () => void;
  canReset: boolean;
  children: ReactNode;
};

/**
 * The filter panel: a bottom sheet on phones, a floating panel from sm up.
 * Changes apply as they're made (the list behind updates), so the footer
 * just confirms how many results are left.
 */
export function FilterSheet({ open, onOpenChange, title = "Filters", resultLabel, onReset, canReset, children }: SheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="gap-0 px-0 pb-0 pt-0 sm:pb-0">
        <SheetHeader className="px-6 pb-2 pt-6">
          <SheetTitle>{title}</SheetTitle>
        </SheetHeader>
        <div className="flex flex-col divide-y divide-(--border) px-6">{children}</div>
        <div className="sticky bottom-0 mt-2 flex items-center gap-2 border-t border-(--border) bg-(--surface) px-6 pb-[calc(var(--safe-bottom)+1rem)] pt-3 sm:pb-4">
          <Button type="button" variant="ghost" onClick={onReset} disabled={!canReset}>
            Reset
          </Button>
          <Button type="button" className="ml-auto" onClick={() => onOpenChange(false)}>
            {resultLabel}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function FilterSection({
  title,
  action,
  children,
}: {
  title: string;
  /** Small text button beside the title ("Clear"). */
  action?: { label: string; onClick: () => void } | null;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium text-(--text)">{title}</h3>
        {action ? (
          <button
            type="button"
            onClick={action.onClick}
            className="text-xs font-medium text-(--accent-text) hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
          >
            {action.label}
          </button>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export type ActiveFilter = { key: string; label: string; onRemove: () => void };

/** What's narrowing the list, each removable on its own. */
export function ActiveFilterChips({ items, onClearAll }: { items: ActiveFilter[]; onClearAll: () => void }) {
  if (items.length === 0) return null;
  return (
    <div className="-my-0.5 flex items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map((f) => (
        <span
          key={f.key}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-(--accent)/60 bg-(--accent)/15 pl-3 pr-1 text-xs font-medium text-(--text)"
        >
          {f.label}
          <button
            type="button"
            aria-label={`Remove ${f.label}`}
            onClick={f.onRemove}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full text-(--muted) hover:bg-(--surface-2) hover:text-(--text) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
          >
            <X aria-hidden className="h-3 w-3" />
          </button>
        </span>
      ))}
      {items.length > 1 ? (
        <button
          type="button"
          onClick={onClearAll}
          className="shrink-0 px-2 text-xs font-medium text-(--muted) hover:text-(--text) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
        >
          Clear all
        </button>
      ) : null}
    </div>
  );
}

type Cat = { id: string; name: string; icon: string; color: string };

/** Two-column checklist of categories with their icons. */
export function CategoryChecklist({
  categories,
  selected,
  onToggle,
}: {
  categories: Cat[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {categories.map((c) => {
        const on = selected.includes(c.id);
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(c.id)}
            className={cn(
              "flex min-h-11 items-center gap-2.5 rounded-input border px-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)",
              on
                ? "border-(--accent) bg-(--accent)/15 text-(--text)"
                : "border-(--border) text-(--muted) hover:bg-(--surface-2) hover:text-(--text)",
            )}
          >
            <CategoryIcon name={c.icon} color={c.color} size="sm" />
            <span className="min-w-0 flex-1 truncate">{c.name}</span>
            <span
              aria-hidden
              className={cn(
                "inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border",
                on ? "border-(--accent) bg-(--accent) text-(--on-accent)" : "border-(--border)",
              )}
            >
              {on ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
