"use client";

import { useMemo, useState } from "react";
import { CalendarRange, Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { FilterToolbar } from "@/components/filters/filter-toolbar";
import {
  ActiveFilterChips,
  CategoryChecklist,
  FilterSection,
  FilterSheet,
  type ActiveFilter,
} from "@/components/filters/filter-sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { chipClassName } from "@/components/ui/chip";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/features/shared/components/DatePicker";
import { currencySymbol, parseAmountToMinor } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import { GroupPills } from "@/features/groups/components/GroupPills";
import { useGroups } from "@/features/groups/components/GroupsContext";
import type { PlainCategory } from "@/db/repositories/categories";
import type { VariableSort } from "../lib/sort";
import {
  AMOUNT_BANDS,
  DEFAULT_SORT,
  activeFilterCount,
  describeRange,
  monthBounds,
  periodLabel,
  presetBounds,
  presetLabel,
  shiftMonth,
  type RangePreset,
  type VariableFiltersState,
} from "../lib/filters";

const SORTS: { value: VariableSort; label: string; chip: string }[] = [
  { value: "date-desc", label: "Newest", chip: "Newest first" },
  { value: "date-asc", label: "Oldest", chip: "Oldest first" },
  { value: "amount-desc", label: "Highest", chip: "Highest first" },
  { value: "amount-asc", label: "Lowest", chip: "Lowest first" },
];

type Props = {
  filters: VariableFiltersState;
  onChange: (next: VariableFiltersState) => void;
  categories: PlainCategory[];
  /** The user's day (UTC midnight). */
  today: Date;
  /** What "Reset" returns the dates to (this month). */
  defaultRange: { start: Date; end: Date };
  currency: string;
  locale: string;
  /** Matching purchases, once known. */
  resultCount: number | null;
  /** Page actions at the end of the row (Import). */
  trailing?: React.ReactNode;
};

export function SpendingFilters({
  filters,
  onChange,
  categories,
  today,
  defaultRange,
  currency,
  locale,
  resultCount,
  trailing,
}: Props) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const variableCats = useMemo(() => categories.filter((c) => c.type === "Variable"), [categories]);
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const groups = useGroups();

  const view = describeRange(filters.start, filters.end, today);
  const set = (patch: Partial<VariableFiltersState>) => onChange({ ...filters, ...patch });
  const wholeMoney = useMemo(
    () => new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 }),
    [currency, locale],
  );
  const money = (p: number) => wholeMoney.format(p / 100);

  const amountLabel = (() => {
    const { minAmountPaise: lo, maxAmountPaise: hi } = filters;
    if (lo !== null && hi !== null) return `${money(lo)}–${money(hi)}`;
    if (lo !== null) return `Over ${money(lo)}`;
    if (hi !== null) return `Under ${money(hi)}`;
    return null;
  })();

  const active: ActiveFilter[] = [
    ...filters.categoryIds.map((id) => ({
      key: `cat:${id}`,
      label: catById.get(id)?.name ?? "Category",
      onRemove: () => set({ categoryIds: filters.categoryIds.filter((c) => c !== id) }),
    })),
    ...(filters.groupId
      ? [{
          key: "group",
          label: groups.find((g) => g.id === filters.groupId)?.name ?? "Group",
          onRemove: () => set({ groupId: null }),
        }]
      : []),
    ...(amountLabel
      ? [{ key: "amount", label: amountLabel, onRemove: () => set({ minAmountPaise: null, maxAmountPaise: null }) }]
      : []),
    ...(filters.sort !== DEFAULT_SORT
      ? [{
          key: "sort",
          label: SORTS.find((s) => s.value === filters.sort)?.chip ?? "Sorted",
          onRemove: () => set({ sort: DEFAULT_SORT }),
        }]
      : []),
  ];

  const clearRefinements = () =>
    set({ categoryIds: [], groupId: null, minAmountPaise: null, maxAmountPaise: null, sort: DEFAULT_SORT });
  const isDefaultRange =
    filters.start?.getTime() === defaultRange.start.getTime() &&
    filters.end?.getTime() === defaultRange.end.getTime();

  const thisMonth = { year: today.getUTCFullYear(), month: today.getUTCMonth() };
  const atCurrentMonth =
    view.kind === "month" && view.year === thisMonth.year && view.month === thisMonth.month;
  const stepMonth = (delta: number) => {
    const from = view.kind === "month" ? view : thisMonth;
    const to = shiftMonth(from.year, from.month, delta);
    set(monthBounds(to.year, to.month));
  };

  const resultLabel =
    resultCount === null
      ? "Done"
      : resultCount === 0
        ? "No purchases match"
        : `Show ${resultCount} ${resultCount === 1 ? "purchase" : "purchases"}`;

  const segment =
    "inline-flex h-10 items-center justify-center text-sm font-medium text-(--text) transition-colors hover:bg-(--surface-2) focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring) disabled:pointer-events-none disabled:opacity-35";

  const periodPicker = (
    <div className="flex h-10 items-center overflow-hidden rounded-full border border-(--border) bg-(--surface)">
      <button
        type="button"
        aria-label="Previous month"
        onClick={() => stepMonth(-1)}
        className={cn(segment, "w-9 pl-1")}
      >
        <ChevronLeft aria-hidden className="h-4 w-4" />
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(segment, "min-w-0 gap-1 px-1.5")}
          aria-label={`Period: ${periodLabel(view, filters.start, filters.end, today, locale)}. Change`}
        >
          <span className="truncate">{periodLabel(view, filters.start, filters.end, today, locale)}</span>
          <ChevronDown aria-hidden className="h-3.5 w-3.5 shrink-0 text-(--muted)" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-[13rem]">
          <PeriodItem
            label="This month"
            on={atCurrentMonth}
            onSelect={() => set(monthBounds(thisMonth.year, thisMonth.month))}
          />
          <PeriodItem
            label="Last month"
            on={
              view.kind === "month" &&
              (() => {
                const l = shiftMonth(thisMonth.year, thisMonth.month, -1);
                return view.year === l.year && view.month === l.month;
              })()
            }
            onSelect={() => {
              const l = shiftMonth(thisMonth.year, thisMonth.month, -1);
              set(monthBounds(l.year, l.month));
            }}
          />
          <DropdownMenuSeparator />
          {(["last-30", "last-90", "this-year", "all"] as RangePreset[]).map((id) => (
            <PeriodItem
              key={id}
              label={presetLabel(id)}
              on={view.kind === "preset" && view.id === id}
              onSelect={() => set(presetBounds(id, today))}
            />
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setCustomOpen(true)}>
            <CalendarRange aria-hidden className="h-4 w-4 text-(--muted)" />
            <span className="flex-1">Pick dates…</span>
            {view.kind === "custom" ? <Check aria-hidden className="h-4 w-4 text-(--accent-text)" /> : null}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <button
        type="button"
        aria-label="Next month"
        onClick={() => stepMonth(1)}
        disabled={atCurrentMonth || view.kind !== "month"}
        className={cn(segment, "w-9 pr-1")}
      >
        <ChevronRight aria-hidden className="h-4 w-4" />
      </button>
    </div>
  );

  return (
    <div className="flex flex-col gap-2">
      <FilterToolbar
        leading={periodPicker}
        search={{
          value: filters.text,
          onChange: (text) => set({ text }),
          placeholder: "Search notes and tags",
          label: "Search spending",
        }}
        filterCount={activeFilterCount(filters)}
        onOpenFilters={() => setSheetOpen(true)}
        trailing={trailing}
      />

      {customOpen || view.kind === "custom" ? (
        <div className="flex flex-wrap items-end gap-2 rounded-card border border-(--border) bg-(--surface) p-3">
          <div className="flex min-w-[9rem] flex-1 flex-col gap-1.5">
            <Label htmlFor="spend-from">From</Label>
            <DatePicker
              id="spend-from"
              value={filters.start}
              onChange={(d) => set({ start: d })}
              {...(filters.end ? { max: filters.end } : {})}
            />
          </div>
          <div className="flex min-w-[9rem] flex-1 flex-col gap-1.5">
            <Label htmlFor="spend-to">To</Label>
            <DatePicker
              id="spend-to"
              value={filters.end}
              onChange={(d) => set({ end: d })}
              {...(filters.start ? { min: filters.start } : {})}
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setCustomOpen(false);
              if (view.kind === "custom") set(defaultRange);
            }}
            className="h-11 px-2 text-sm font-medium text-(--muted) hover:text-(--text)"
          >
            {view.kind === "custom" ? "Back to this month" : "Done"}
          </button>
        </div>
      ) : null}

      <ActiveFilterChips items={active} onClearAll={clearRefinements} />

      <FilterSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Filter spending"
        resultLabel={resultLabel}
        canReset={active.length > 0 || !isDefaultRange}
        onReset={() => onChange({ ...filters, ...defaultRange, categoryIds: [], groupId: null, minAmountPaise: null, maxAmountPaise: null, sort: DEFAULT_SORT })}
      >
        <FilterSection title="Sort by">
          <SegmentedControl
            ariaLabel="Sort by"
            fullWidth
            size="sm"
            value={filters.sort}
            onChange={(sort) => set({ sort })}
            options={SORTS.map((s) => ({ value: s.value, label: s.label }))}
          />
        </FilterSection>

        <FilterSection
          title="Amount"
          action={amountLabel ? { label: "Clear", onClick: () => set({ minAmountPaise: null, maxAmountPaise: null }) } : null}
        >
          <div className="flex flex-wrap gap-1.5">
            {AMOUNT_BANDS.map((b) => {
              const on = filters.minAmountPaise === b.min && filters.maxAmountPaise === b.max;
              const label =
                b.min === null ? `Under ${money(b.max!)}` : b.max === null ? `Over ${money(b.min)}` : `${money(b.min)}–${money(b.max)}`;
              return (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    on ? set({ minAmountPaise: null, maxAmountPaise: null }) : set({ minAmountPaise: b.min, maxAmountPaise: b.max })
                  }
                  className={chipClassName(on)}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <AmountBound
              label="Minimum"
              symbol={currencySymbol(currency, locale)}
              value={filters.minAmountPaise}
              onChange={(v) => set({ minAmountPaise: v })}
            />
            <span aria-hidden className="text-(--muted)">–</span>
            <AmountBound
              label="Maximum"
              symbol={currencySymbol(currency, locale)}
              value={filters.maxAmountPaise}
              onChange={(v) => set({ maxAmountPaise: v })}
            />
          </div>
          {filters.minAmountPaise !== null &&
          filters.maxAmountPaise !== null &&
          filters.minAmountPaise > filters.maxAmountPaise ? (
            <p role="alert" className="text-xs text-(--danger-text)">
              The minimum is above the maximum, so nothing can match.
            </p>
          ) : null}
        </FilterSection>

        {groups.length > 0 ? (
          <FilterSection title="Group">
            <GroupPills groups={groups} value={filters.groupId} onChange={(groupId) => set({ groupId })} wrap />
          </FilterSection>
        ) : null}

        {variableCats.length > 0 ? (
          <FilterSection
            title="Categories"
            action={filters.categoryIds.length > 0 ? { label: "Clear", onClick: () => set({ categoryIds: [] }) } : null}
          >
            <CategoryChecklist
              categories={variableCats}
              selected={filters.categoryIds}
              onToggle={(id) =>
                set({
                  categoryIds: filters.categoryIds.includes(id)
                    ? filters.categoryIds.filter((c) => c !== id)
                    : [...filters.categoryIds, id],
                })
              }
            />
          </FilterSection>
        ) : null}
      </FilterSheet>
    </div>
  );
}

function PeriodItem({ label, on, onSelect }: { label: string; on: boolean; onSelect: () => void }) {
  return (
    <DropdownMenuItem onSelect={onSelect}>
      <span className="flex-1">{label}</span>
      {on ? <Check aria-hidden className="h-4 w-4 text-(--accent-text)" /> : null}
    </DropdownMenuItem>
  );
}

const toField = (p: number | null) => (p === null ? "" : String(p / 100));

/** A currency-prefixed bound that commits paise (null when blank) and keeps
 *  its own draft so "12." isn't rewritten mid-keystroke. */
function AmountBound({
  label,
  symbol,
  value,
  onChange,
}: {
  label: string;
  symbol: string;
  value: number | null;
  onChange: (paise: number | null) => void;
}) {
  const [draft, setDraft] = useState(toField(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setDraft(toField(value));
  }
  return (
    <label className="flex h-11 min-w-0 flex-1 items-center gap-1.5 rounded-input border border-(--border) bg-(--bg) px-3 focus-within:border-(--accent) focus-within:ring-2 focus-within:ring-(--ring)">
      <span aria-hidden className="text-sm text-(--muted)">{symbol}</span>
      <input
        aria-label={label}
        inputMode="decimal"
        placeholder={label === "Minimum" ? "Min" : "Max"}
        value={draft}
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          if (next.trim() === "") return onChange(null);
          const paise = parseAmountToMinor(next);
          if (paise !== null) onChange(paise);
        }}
        className="h-full min-w-0 flex-1 bg-transparent text-base pb-num text-(--text) pointer-fine:text-sm outline-none placeholder:text-(--muted)"
        style={{ outline: "none" }}
      />
    </label>
  );
}
