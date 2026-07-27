import type { BucketUnit } from "./bucket-boundaries";

const dayFmt = new Map<string, Intl.DateTimeFormat>();
const monthFmt = new Map<string, Intl.DateTimeFormat>();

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

function getMonthFmt(locale: string): Intl.DateTimeFormat {
  let f = monthFmt.get(locale);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
    monthFmt.set(locale, f);
  }
  return f;
}

/**
 * Render a bucket's boundary date for chart X-axis or tooltip display.
 * The date passed in is the *start* of the bucket (day, ISO Monday of
 * the week, or first of the month) — the caller is responsible for
 * passing the correctly-aligned boundary.
 */
export function formatBucketLabel(
  date: Date,
  unit: BucketUnit,
  locale: string,
): string {
  if (unit === "month") return getMonthFmt(locale).format(date);
  return getDayFmt(locale).format(date);
}
