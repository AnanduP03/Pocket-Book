"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { getInternal } from "@/lib/internal-api";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";
import { cn } from "@/lib/utils";
import { matchScore, parseAmountQuery } from "../lib/match";
import type { SearchItem, SearchResults } from "../types";

/** Screens, matched on the client so "budg" ↵ works before any request. */
const PAGES: { title: string; href: string; keywords: string }[] = [
  { title: "Home", href: "/dashboard", keywords: "dashboard overview free cash" },
  { title: "Bills", href: "/fixed", keywords: "fixed subscriptions recurring" },
  { title: "Spending", href: "/variable", keywords: "variable expenses transactions" },
  { title: "Groups", href: "/groups", keywords: "trip project event spending" },
  { title: "Money", href: "/money", keywords: "hub" },
  { title: "Budgets", href: "/budgets", keywords: "limits plan" },
  { title: "Cards", href: "/cards", keywords: "credit card statement bill due" },
  { title: "Insights", href: "/dashboard/insights", keywords: "charts analytics trends" },
  { title: "Reports", href: "/reports", keywords: "summary export pdf csv yearly monthly" },
  { title: "Income", href: "/income", keywords: "salary" },
  { title: "Savings", href: "/savings", keywords: "goals" },
  { title: "Owed to you", href: "/receivables", keywords: "receivables loans lent" },
  { title: "Categories", href: "/categories", keywords: "" },
  { title: "Settings", href: "/settings", keywords: "preferences" },
  { title: "Export data", href: "/settings/export", keywords: "backup csv json download" },
];

type Row = SearchItem & { group: string };

export function SearchPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const q = useDebouncedValue(query.trim(), 200);
  const searchable = q.length >= 2 || parseAmountQuery(q) !== null;

  const { data, isFetching, isError } = useQuery<SearchResults>({
    queryKey: ["search", q],
    queryFn: ({ signal }) =>
      getInternal<SearchResults>(`/api/internal/search?q=${encodeURIComponent(q)}`, { signal }),
    enabled: open && searchable,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const rows: Row[] = useMemo(() => {
    const typed = query.trim();
    const pages = (typed
      ? PAGES.filter((p) => matchScore(`${p.title} ${p.keywords}`, typed) >= 2)
      : PAGES.slice(0, 7)
    ).map((p) => ({ id: p.href, kind: "category" as const, title: p.title, subtitle: "Go to", href: p.href, group: typed ? "Screens" : "Jump to" }));
    const records = searchable && data?.query === q
      ? data.groups.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })))
      : [];
    return [...pages.slice(0, typed ? 3 : 7), ...records];
  }, [query, data, q, searchable]);


  function go(row: Row | undefined) {
    if (!row) return;
    onOpenChange(false);
    router.push(row.href);
  }

  const waiting = searchable && (isFetching || data?.query !== q);
  const empty = searchable && !waiting && !isError && rows.length === 0;
  let lastGroup = "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        // Radix focuses the first focusable element: the input.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          inputRef.current?.focus();
        }}
        className="top-[max(1rem,8vh)] max-h-[min(80dvh,640px)] max-w-xl -translate-y-0 gap-0 overflow-hidden p-0"
      >
        <DialogTitle className="sr-only">Search</DialogTitle>
        {/* Focus shows on the whole row (inset ring); the input's own outline
            would draw a box inside the header. */}
        <div className="flex items-center gap-2 border-b border-(--border) px-4 focus-within:shadow-[inset_0_-2px_0_var(--ring)]">
          <Search aria-hidden className="h-4 w-4 shrink-0 text-(--muted)" />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded={rows.length > 0}
            aria-controls={listId}
            aria-activedescendant={rows[active] ? `${listId}-${active}` : undefined}
            aria-autocomplete="list"
            aria-label="Search spending, bills, categories, budgets and more"
            placeholder="Search spends, bills, categories, amounts…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(rows.length - 1, a + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                go(rows[active]);
              }
            }}
            style={{ outline: "none" }}
            className="h-14 min-w-0 flex-1 bg-transparent text-base text-(--text) placeholder:text-(--muted)"
          />
          <kbd className="hidden rounded-xs border border-(--border) px-1.5 text-[11px] text-(--muted) sm:inline">Esc</kbd>
        </div>

        <div className="overflow-y-auto overscroll-contain py-2">
          <ul id={listId} role="listbox" aria-label="Results">
            {rows.map((r, i) => {
              const header = r.group !== lastGroup ? r.group : null;
              lastGroup = r.group;
              return (
                <li key={`${r.group}-${r.id}`} role="presentation">
                  {header ? (
                    <p role="presentation" className="eyebrow px-4 pb-1 pt-3 text-(--muted)">
                      {header}
                    </p>
                  ) : null}
                  <div
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    onMouseMove={() => setActive(i)}
                    onClick={() => go(r)}
                    className={cn(
                      "mx-2 flex cursor-pointer items-center gap-3 rounded-input px-3 py-2.5",
                      i === active && "bg-(--surface-2)",
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-(--text)">{r.title}</span>
                      <span className="block truncate text-xs text-(--muted)">{r.subtitle}</span>
                    </span>
                    {r.amount ? <span className="pb-num shrink-0 text-sm text-(--text)">{r.amount}</span> : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <p aria-live="polite" className="px-4 py-3 text-sm text-(--muted) empty:hidden">
            {isError
              ? "Search isn't available right now. Try again in a moment."
              : empty
                ? `Nothing matches “${q}”. Try a shorter word, or an amount like 240.`
                : waiting && rows.length === 0
                  ? "Searching…"
                  : query.trim().length === 1 && !searchable
                    ? "Keep typing…"
                    : ""}
          </p>
        </div>
        <p className="hidden border-t border-(--border) px-4 py-2 text-[11px] text-(--muted) sm:block">
          ↑↓ to move · ↵ to open · Esc to close
        </p>
      </DialogContent>
    </Dialog>
  );
}
