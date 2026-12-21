"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { cn } from "@/lib/utils";
import { FREQUENCY_FILTERS, type FrequencyBucket } from "../lib/frequency";
import type { PlainCategory } from "@/db/repositories/categories";

export type BillStatusFilter = "upcoming" | "paid" | "ended";

export type FixedFiltersState = {
  categoryIds: string[];
  text: string;
  statuses: BillStatusFilter[];
  frequencies: FrequencyBucket[];
};

const STATUS_FILTERS: { value: BillStatusFilter; label: string }[] = [
  { value: "upcoming", label: "Unpaid" },
  { value: "paid", label: "Paid" },
  { value: "ended", label: "Ended" },
];

type Props = {
  filters: FixedFiltersState;
  onChange: (next: FixedFiltersState) => void;
  categories: PlainCategory[];
  /** Bills per status chip (before the status filter is applied). */
  counts?: Partial<Record<BillStatusFilter, number>>;
};

function toggle<T>(list: T[], value: T): T[] {
  const set = new Set(list);
  if (set.has(value)) set.delete(value);
  else set.add(value);
  return [...set];
}

/**
 * Unified filter bar for /fixed: free-text search plus an expandable panel
 * that filters by status, frequency, and category. Mirrors the mobile
 * pattern where the search field replaces the trigger row rather than
 * stacking below it.
 */
export function FilterBar({ filters, onChange, categories, counts }: Props) {
  const [open, setOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const panelId = useId();

  const fixedCats = useMemo(
    () => categories.filter((c) => c.type === "Fixed"),
    [categories],
  );

  // Status is a single-choice chip row; the panel holds the rarer
  // frequency and category filters.
  const activeCount = filters.categoryIds.length + filters.frequencies.length;
  const panelOrTextActive = activeCount > 0 || filters.text.length > 0;
  const status = filters.statuses.length === 1 ? filters.statuses[0] : null;
  const allSelected = filters.statuses.length === 0;

  function clearPanel() {
    onChange({ ...filters, categoryIds: [], text: "", frequencies: [] });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        {mobileSearchOpen ? (
          // Mobile: search input REPLACES the row (does not open below it).
          <div className="relative flex-1 sm:hidden">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-(--muted)"
            />
            <Input
              id="fixed-filter-text-mobile"
              aria-label="Search fixed expenses"
              placeholder="Search bills…"
              value={filters.text}
              onChange={(e) => onChange({ ...filters, text: e.target.value })}
              onBlur={() => {
                if (filters.text.length === 0) setMobileSearchOpen(false);
              }}
              autoFocus
              className="pl-8"
            />
          </div>
        ) : null}

        <div
          role="radiogroup"
          aria-label="Bill status"
          className={cn(
            "-my-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-1 pr-4 [mask-image:linear-gradient(to_right,black_calc(100%-1.25rem),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            mobileSearchOpen && "hidden sm:flex",
          )}
        >
          <StatusChip
            selected={allSelected}
            onClick={() => onChange({ ...filters, statuses: [] })}
          >
            All
          </StatusChip>
          {STATUS_FILTERS.map((st) => {
            const n = counts?.[st.value];
            return (
              <StatusChip
                key={st.value}
                selected={status === st.value}
                onClick={() =>
                  onChange({
                    ...filters,
                    statuses: status === st.value ? [] : [st.value],
                  })
                }
              >
                {st.label}
                {n ? <span className="pb-num opacity-70">{n}</span> : null}
              </StatusChip>
            );
          })}
        </div>

        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={
            activeCount > 0 ? `More filters, ${activeCount} active` : "More filters"
          }
          onClick={() => setOpen((o) => !o)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && open) setOpen(false);
          }}
          className={cn(
            "relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-(--border) bg-(--surface) text-(--text) transition-colors hover:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)",
            open && "bg-(--surface-2)",
            mobileSearchOpen && "hidden sm:inline-flex",
          )}
        >
          <SlidersHorizontal aria-hidden className="h-4 w-4" />
          {activeCount > 0 ? (
            <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-(--accent) px-1 text-caption font-semibold leading-none pb-num text-(--accent-fg)">
              {activeCount}
            </span>
          ) : null}
        </button>

        <div className="relative hidden flex-1 sm:block">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-(--muted)"
          />
          <Input
            id="fixed-filter-text-desktop"
            aria-label="Search fixed expenses"
            placeholder="Search bills…"
            value={filters.text}
            onChange={(e) => onChange({ ...filters, text: e.target.value })}
            className="pl-8"
          />
        </div>

        {!mobileSearchOpen ? (
          <button
            type="button"
            aria-label="Open search"
            aria-expanded={false}
            onClick={() => setMobileSearchOpen(true)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-(--border) bg-(--surface) text-(--text) sm:hidden"
          >
            <Search aria-hidden className="h-4 w-4" />
          </button>
        ) : null}

        {panelOrTextActive ? (
          <Button type="button" variant="ghost" size="sm" onClick={clearPanel}>
            <X className="h-3.5 w-3.5" aria-hidden /> Clear
          </Button>
        ) : null}
      </div>

      <div
        id={panelId}
        className="grid"
        style={{
          gridTemplateRows: open ? "1fr" : "0fr",
          transition: "grid-template-rows 200ms ease",
        }}
        aria-hidden={!open}
      >
        <div className="overflow-hidden">
          <div className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-(--border) bg-(--surface) p-4">
            <FilterGroup label="Frequency">
              {FREQUENCY_FILTERS.map((f) => (
                <ChipToggle
                  key={f.bucket}
                  selected={filters.frequencies.includes(f.bucket)}
                  onClick={() =>
                    onChange({
                      ...filters,
                      frequencies: toggle(filters.frequencies, f.bucket),
                    })
                  }
                >
                  {f.label}
                </ChipToggle>
              ))}
            </FilterGroup>

            <FilterGroup label="Categories">
              {fixedCats.length > 0 ? (
                fixedCats.map((c) => (
                  <ChipToggle
                    key={c.id}
                    selected={filters.categoryIds.includes(c.id)}
                    onClick={() =>
                      onChange({
                        ...filters,
                        categoryIds: toggle(filters.categoryIds, c.id),
                      })
                    }
                  >
                    <CategoryIcon name={c.icon} color={c.color} size="sm" />
                    {c.name}
                  </ChipToggle>
                ))
              ) : (
                <p className="text-xs text-(--muted)">
                  No Fixed-type categories yet.
                </p>
              )}
            </FilterGroup>
          </div>
        </div>
      </div>
    </div>
  );
}

function FilterGroup({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="mt-2 flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function ChipToggle({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
        selected
          ? "border-(--accent) bg-(--accent)/45 text-(--text) ring-1 ring-(--accent)"
          : "border-(--border) bg-(--surface) text-(--muted) hover:bg-(--surface-2) hover:text-(--text)",
      )}
    >
      {children}
    </button>
  );
}

function StatusChip({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[0.8125rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)",
        selected
          ? "border-(--text) bg-(--text) text-(--bg)"
          : "border-(--border) bg-(--surface) text-(--muted) hover:text-(--text)",
      )}
    >
      {children}
    </button>
  );
}
