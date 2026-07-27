import { startOfMonthUtc, endOfMonthUtc, daysAgoUtc } from "@/lib/format/date";

const DAY_MS = 86_400_000;

const dayFmt = new Map<string, Intl.DateTimeFormat>();
function getDayFmt(locale: string): Intl.DateTimeFormat {
  let f = dayFmt.get(locale);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
    dayFmt.set(locale, f);
  }
  return f;
}

function sameDay(a: Date | null, b: Date | null): boolean {
  if (!a || !b) return a === b;
  return a.getTime() === b.getTime();
}

function utcMidnight(d: Date): Date {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
}

/**
 * Human-readable label for a filter's date range. Recognizes the same
 * preset shapes as `VariableFilterPill` and returns their friendly
 * names; falls back to a formatted date span for custom ranges.
 *
 * `now` is parameterized for testability (preset detection is
 * time-sensitive: "This month" depends on today's month).
 */
export function rangeLabel(
  start: Date | null,
  end: Date | null,
  now: Date,
  locale: string,
): string {
  if (start === null && end === null) return "All time";

  if (start && end) {
    // This month = start-of-current-month → end-of-current-month.
    if (
      sameDay(start, startOfMonthUtc(now)) &&
      sameDay(end, endOfMonthUtc(now))
    ) {
      return "This month";
    }
    // Last 30 = daysAgo(30) → today (UTC midnight).
    const today = utcMidnight(now);
    if (sameDay(start, daysAgoUtc(30, now)) && sameDay(end, today)) {
      return "Last 30 days";
    }
    if (sameDay(start, daysAgoUtc(90, now)) && sameDay(end, today)) {
      return "Last 90 days";
    }
    if (sameDay(start, end)) {
      return getDayFmt(locale).format(start);
    }
    return `${getDayFmt(locale).format(start)} – ${getDayFmt(locale).format(end)}`;
  }

  // Only one bound set — describe openly.
  if (start) return `From ${getDayFmt(locale).format(start)}`;
  if (end) return `Until ${getDayFmt(locale).format(end)}`;
  return "All time";
}

/**
 * Describe the same-length window immediately before the filter's
 * range. Returns null when the range is unbounded (no meaningful prior
 * period exists for "All time" or one-sided filters).
 *
 * Example: range May 1–May 15 → prior window Apr 16–Apr 30.
 */
export function priorWindowLabel(
  start: Date | null,
  end: Date | null,
  locale: string,
): string | null {
  if (!start || !end) return null;
  const s = utcMidnight(start);
  const e = utcMidnight(end);
  if (e.getTime() < s.getTime()) return null;
  const priorEnd = new Date(s.getTime() - DAY_MS);
  const spanDays = Math.round((e.getTime() - s.getTime()) / DAY_MS);
  const priorStart = new Date(priorEnd.getTime() - spanDays * DAY_MS);
  return `${getDayFmt(locale).format(priorStart)} – ${getDayFmt(locale).format(priorEnd)}`;
}
