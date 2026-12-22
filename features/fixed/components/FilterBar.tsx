"use client";

import { useMemo, useState, type ReactNode } from "react";
import { FilterToolbar } from "@/components/filters/filter-toolbar";
import {
  ActiveFilterChips,
  CategoryChecklist,
  FilterSection,
  FilterSheet,
  type ActiveFilter,
} from "@/components/filters/filter-sheet";
import { chipClassName } from "@/components/ui/chip";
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
  /** Overrides chip labels so they match the list's section titles
   *  (e.g. "Paused" when every inactive bill is paused, not ended). */
  labels?: Partial<Record<BillStatusFilter, string>>;
  /** Bills left after every filter, for the sheet's button. */
  resultCount?: number;
};

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/**
 * Bills filters: status chips in the row (the common switch), search, and a
 * sheet for the rarer frequency and category filters.
 */
export function FilterBar({ filters, onChange, categories, counts, labels, resultCount }: Props) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const fixedCats = useMemo(() => categories.filter((c) => c.type === "Fixed"), [categories]);
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const status = filters.statuses.length === 1 ? filters.statuses[0] : null;
  const set = (patch: Partial<FixedFiltersState>) => onChange({ ...filters, ...patch });

  const active: ActiveFilter[] = [
    ...filters.frequencies.map((f) => ({
      key: `freq:${f}`,
      label: FREQUENCY_FILTERS.find((x) => x.bucket === f)?.label ?? f,
      onRemove: () => set({ frequencies: filters.frequencies.filter((x) => x !== f) }),
    })),
    ...filters.categoryIds.map((id) => ({
      key: `cat:${id}`,
      label: catById.get(id)?.name ?? "Category",
      onRemove: () => set({ categoryIds: filters.categoryIds.filter((c) => c !== id) }),
    })),
  ];
  const clearSheet = () => set({ categoryIds: [], frequencies: [] });

  const statusChips = (
    <div
      role="radiogroup"
      aria-label="Bill status"
      className="-my-1 flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-1 pr-4 [mask-image:linear-gradient(to_right,black_calc(100%-1.25rem),transparent)] [scrollbar-width:none] sm:[mask-image:none] [&::-webkit-scrollbar]:hidden"
    >
      <StatusChip selected={filters.statuses.length === 0} onClick={() => set({ statuses: [] })}>
        All
      </StatusChip>
      {STATUS_FILTERS.map((st) => {
        const n = counts?.[st.value];
        return (
          <StatusChip
            key={st.value}
            selected={status === st.value}
            onClick={() => set({ statuses: status === st.value ? [] : [st.value] })}
          >
            {labels?.[st.value] ?? st.label}
            {n ? <span className="pb-num opacity-70">{n}</span> : null}
          </StatusChip>
        );
      })}
    </div>
  );

  const resultLabel =
    resultCount === undefined
      ? "Done"
      : resultCount === 0
        ? "No bills match"
        : `Show ${resultCount} ${resultCount === 1 ? "bill" : "bills"}`;

  return (
    <div className="flex flex-col gap-2">
      <FilterToolbar
        leading={statusChips}
        leadingGrows
        search={{
          value: filters.text,
          onChange: (text) => set({ text }),
          placeholder: "Search bills",
          label: "Search bills",
        }}
        filterCount={active.length}
        onOpenFilters={() => setSheetOpen(true)}
      />
      <ActiveFilterChips items={active} onClearAll={clearSheet} />

      <FilterSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Filter bills"
        resultLabel={resultLabel}
        canReset={active.length > 0}
        onReset={clearSheet}
      >
        <FilterSection
          title="How often"
          action={filters.frequencies.length ? { label: "Clear", onClick: () => set({ frequencies: [] }) } : null}
        >
          <div className="flex flex-wrap gap-1.5">
            {FREQUENCY_FILTERS.map((f) => {
              const on = filters.frequencies.includes(f.bucket);
              return (
                <button
                  key={f.bucket}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set({ frequencies: toggle(filters.frequencies, f.bucket) })}
                  className={chipClassName(on)}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </FilterSection>
        <FilterSection
          title="Categories"
          action={filters.categoryIds.length ? { label: "Clear", onClick: () => set({ categoryIds: [] }) } : null}
        >
          {fixedCats.length > 0 ? (
            <CategoryChecklist
              categories={fixedCats}
              selected={filters.categoryIds}
              onToggle={(id) => set({ categoryIds: toggle(filters.categoryIds, id) })}
            />
          ) : (
            <p className="text-sm text-(--muted)">No bill categories yet.</p>
          )}
        </FilterSection>
      </FilterSheet>
    </div>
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
        "inline-flex h-10 shrink-0 items-center gap-1 rounded-full border px-3.5 text-[0.8125rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)",
        selected
          ? "border-(--text) bg-(--text) text-(--bg)"
          : "border-(--border) bg-(--surface) text-(--muted) hover:text-(--text)",
      )}
    >
      {children}
    </button>
  );
}
