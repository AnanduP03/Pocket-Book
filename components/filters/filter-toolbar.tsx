"use client";

import { useRef, useState, type ReactNode } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  /** Controls before the search (period picker, status chips). Hidden on
   *  phones while the search is open, so the field gets the whole row. */
  leading?: ReactNode;
  /** Let `leading` take the spare width (scrolling chip rows). */
  leadingGrows?: boolean;
  search: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
    label: string;
  };
  /** Filters beyond search and the leading controls; shown as a badge. */
  filterCount: number;
  onOpenFilters: () => void;
  trailing?: ReactNode;
};

const iconButton =
  "relative inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border border-(--border) bg-(--surface) text-sm font-medium text-(--text) transition-colors hover:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)";

/**
 * One row for every list's filters: leading controls, search, a Filters
 * button that opens the sheet, then page actions. On phones the search is
 * an icon that expands across the row.
 */
export function FilterToolbar({ leading, leadingGrows, search, filterCount, onOpenFilters, trailing }: Props) {
  const [searchOpen, setSearchOpen] = useState(search.value.length > 0);
  const inputRef = useRef<HTMLInputElement>(null);
  const showingSearch = searchOpen || search.value.length > 0;

  return (
    <div className="flex items-center gap-2">
      {leading ? (
        <div className={cn("flex min-w-0 items-center", leadingGrows && "flex-1", showingSearch && "hidden sm:flex")}>
          {leading}
        </div>
      ) : null}

      <label
        className={cn(
          "relative h-10 min-w-0 flex-1 items-center rounded-full border border-(--border) bg-(--surface) transition-colors focus-within:border-(--accent) focus-within:ring-2 focus-within:ring-(--ring)",
          showingSearch ? "flex" : "hidden sm:flex",
          leadingGrows && "sm:max-w-xs",
        )}
      >
        <span className="sr-only">{search.label}</span>
        <Search aria-hidden className="pointer-events-none ml-3.5 h-4 w-4 shrink-0 text-(--muted)" />
        <input
          ref={inputRef}
          type="search"
          value={search.value}
          onChange={(e) => search.onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              search.onChange("");
              setSearchOpen(false);
            }
          }}
          onBlur={() => {
            if (search.value.length === 0) setSearchOpen(false);
          }}
          placeholder={search.placeholder}
          className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-base text-(--text) pointer-fine:text-sm outline-none placeholder:text-(--muted) [&::-webkit-search-cancel-button]:hidden"
          // The pill shows the focus ring; the global outline would draw a box in it.
          style={{ outline: "none" }}
        />
        {search.value ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              search.onChange("");
              inputRef.current?.focus();
            }}
            className="mr-1.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-(--muted) hover:bg-(--surface-2) hover:text-(--text)"
          >
            <X aria-hidden className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </label>

      {showingSearch ? null : (
        <button
          type="button"
          aria-label={search.label}
          onClick={() => {
            setSearchOpen(true);
            requestAnimationFrame(() => inputRef.current?.focus());
          }}
          className={cn(iconButton, "ml-auto w-10 sm:hidden")}
        >
          <Search aria-hidden className="h-4 w-4" />
        </button>
      )}

      <button
        type="button"
        onClick={onOpenFilters}
        aria-label={filterCount > 0 ? `Filters, ${filterCount} on` : "Filters"}
        className={cn(iconButton, "w-10 sm:w-auto sm:px-3.5", filterCount > 0 && "border-(--accent)")}
      >
        <SlidersHorizontal aria-hidden className="h-4 w-4" />
        <span className="hidden sm:inline">Filters</span>
        {filterCount > 0 ? (
          <span className="absolute -right-1 -top-1 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-(--accent) px-1 text-caption font-semibold leading-none pb-num text-(--on-accent) sm:static sm:h-5 sm:min-w-5">
            {filterCount}
          </span>
        ) : null}
      </button>

      {trailing}
    </div>
  );
}
