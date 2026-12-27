/**
 * Spending filter state and the date-range logic behind the period
 * picker. Pure: no clock, `today` is passed in (the user's day, UTC midnight).
 */
import type { VariableSort } from "./sort";

export type VariableFiltersState = {
  start: Date | null;
  end: Date | null;
  categoryIds: string[];
  groupId: string | null;
  text: string;
  sort: VariableSort;
  /** Inclusive amount bounds in paise; null = unbounded. */
  minAmountPaise: number | null;
  maxAmountPaise: number | null;
};

export const DEFAULT_SORT: VariableSort = "date-desc";

export type RangePreset = "last-30" | "last-90" | "this-year" | "all";

/** What a start/end pair is, as the period picker shows it. */
export type PeriodView =
  | { kind: "month"; year: number; month: number }
  | { kind: "preset"; id: RangePreset }
  | { kind: "custom" };

const DAY_MS = 86_400_000;
const time = (d: Date | null) => d?.getTime() ?? null;

export function monthBounds(year: number, month: number): { start: Date; end: Date } {
  return {
    start: new Date(Date.UTC(year, month, 1)),
    end: new Date(Date.UTC(year, month + 1, 0)),
  };
}

export function presetBounds(id: RangePreset, today: Date): { start: Date | null; end: Date | null } {
  switch (id) {
    // Inclusive of today: "last 30 days" is today and the 29 before it.
    case "last-30":
      return { start: new Date(today.getTime() - 29 * DAY_MS), end: today };
    case "last-90":
      return { start: new Date(today.getTime() - 89 * DAY_MS), end: today };
    case "this-year":
      return { start: new Date(Date.UTC(today.getUTCFullYear(), 0, 1)), end: today };
    case "all":
      return { start: null, end: null };
  }
}

const PRESETS: RangePreset[] = ["last-30", "last-90", "this-year", "all"];

export function describeRange(start: Date | null, end: Date | null, today: Date): PeriodView {
  if (start && end) {
    const { start: ms, end: me } = monthBounds(start.getUTCFullYear(), start.getUTCMonth());
    if (ms.getTime() === start.getTime() && me.getTime() === end.getTime()) {
      return { kind: "month", year: start.getUTCFullYear(), month: start.getUTCMonth() };
    }
  }
  for (const id of PRESETS) {
    const b = presetBounds(id, today);
    if (time(b.start) === time(start) && time(b.end) === time(end)) return { kind: "preset", id };
  }
  return { kind: "custom" };
}

/** The month `delta` months from a month view. */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const idx = year * 12 + month + delta;
  return { year: Math.floor(idx / 12), month: ((idx % 12) + 12) % 12 };
}

const PRESET_LABELS: Record<RangePreset, string> = {
  "last-30": "Last 30 days",
  "last-90": "Last 90 days",
  "this-year": "This year",
  all: "All time",
};

export function presetLabel(id: RangePreset): string {
  return PRESET_LABELS[id];
}

/** "December", "November 2025", "Last 30 days", "3 Dec – 18 Dec". */
export function periodLabel(
  view: PeriodView,
  start: Date | null,
  end: Date | null,
  today: Date,
  locale: string,
): string {
  if (view.kind === "preset") return PRESET_LABELS[view.id];
  if (view.kind === "month") {
    return new Intl.DateTimeFormat(locale, {
      month: "long",
      ...(view.year === today.getUTCFullYear() ? {} : { year: "numeric" }),
      timeZone: "UTC",
    }).format(new Date(Date.UTC(view.year, view.month, 1)));
  }
  const fmt = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    ...(start && end && start.getUTCFullYear() !== end.getUTCFullYear() ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
  if (start && end) return `${fmt.format(start)} – ${fmt.format(end)}`;
  if (start) return `From ${fmt.format(start)}`;
  if (end) return `Until ${fmt.format(end)}`;
  return PRESET_LABELS.all;
}

/** Quick amount ranges offered in the filter sheet, in paise. */
export const AMOUNT_BANDS: { id: string; min: number | null; max: number | null }[] = [
  { id: "under-200", min: null, max: 200_00 },
  { id: "200-1000", min: 200_00, max: 1_000_00 },
  { id: "1000-5000", min: 1_000_00, max: 5_000_00 },
  { id: "over-5000", min: 5_000_00, max: null },
];

/** How many filters are on beyond the period and search (for the badge). */
export function activeFilterCount(f: VariableFiltersState): number {
  return (
    f.categoryIds.length +
    (f.groupId ? 1 : 0) +
    (f.minAmountPaise !== null || f.maxAmountPaise !== null ? 1 : 0) +
    (f.sort !== DEFAULT_SORT ? 1 : 0)
  );
}
