export function utcMidnight(d: Date): Date {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
}

/** INR-first app: used when the user has no explicit time zone setting. */
export const DEFAULT_TIME_ZONE = "Asia/Kolkata";

/**
 * The user's current calendar date in `timeZone`, encoded as UTC midnight
 * (the app's storage convention for dates). Works on server and client.
 */
export function todayInTimeZone(
  timeZone: string = DEFAULT_TIME_ZONE,
  now: Date = new Date(),
): Date {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
  } catch {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: DEFAULT_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
  }
  const get = (t: string) =>
    Number(parts.find((p) => p.type === t)?.value ?? "0");
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day")));
}

/** Today's calendar date (UTC-midnight encoded) in the default time zone. */
export function todayUtc(): Date {
  return todayInTimeZone();
}

export function toDateInputValue(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function fromDateInputValue(s: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!match) return null;
  const [, y, m, day] = match;
  const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(day)));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

const dateFormatters = new Map<string, Intl.DateTimeFormat>();
function dateFormatter(locale: string): Intl.DateTimeFormat {
  let f = dateFormatters.get(locale);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    dateFormatters.set(locale, f);
  }
  return f;
}

const weekdayFormatters = new Map<string, Intl.DateTimeFormat>();
function weekdayFormatter(locale: string): Intl.DateTimeFormat {
  let f = weekdayFormatters.get(locale);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, { weekday: "long" });
    weekdayFormatters.set(locale, f);
  }
  return f;
}

export function formatDate(d: Date, locale: string = "en-IN"): string {
  return dateFormatter(locale).format(d);
}

/** `today`: the user's day (todayInTimeZone); defaults to the app zone. */
export function formatDateRelative(
  d: Date,
  locale: string = "en-IN",
  today: Date = todayUtc(),
): string {
  const diffMs = utcMidnight(d).getTime() - today.getTime();
  const diffDays = Math.round(diffMs / 86_400_000);
  if (diffDays === 0) return "Today";
  if (diffDays === -1) return "Yesterday";
  if (diffDays === 1) return "Tomorrow";
  if (diffDays > -7 && diffDays < 0) {
    return weekdayFormatter(locale).format(d);
  }
  return formatDate(d, locale);
}

export function startOfMonthUtc(ref: Date = new Date()): Date {
  return new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), 1));
}

export function endOfMonthUtc(ref: Date = new Date()): Date {
  return new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() + 1, 0));
}

export function daysAgoUtc(days: number, ref: Date = new Date()): Date {
  const base = utcMidnight(ref);
  return new Date(base.getTime() - days * 86_400_000);
}

/** `d` shifted by `days` whole UTC days (DST-free: dates are UTC-encoded). */
export function addUtcDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 86_400_000);
}

/**
 * Exclusive upper bound for an inclusive calendar-day `end`: the UTC
 * midnight after `end`'s UTC date. Lets range queries be half-open
 * (`[start, nextStart)`) while callers keep passing inclusive end days
 * (e.g. `endOfMonthUtc`, or an end-of-day instant like 23:59:59.999).
 */
export function exclusiveEndOfDay(end: Date): Date {
  return addUtcDays(utcMidnight(end), 1);
}

/** First day of the month after `ref`'s UTC month, at UTC midnight. */
export function startOfNextMonthUtc(ref: Date = new Date()): Date {
  return new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() + 1, 1));
}

/** True when `tz` is an IANA time zone this runtime understands. */
export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || tz.length === 0 || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;

function strictUtcDate(y: number, m: number, d: number): Date | null {
  if (y < 1970 || y > 2200) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  // Reject rollovers like 2026-02-30.
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

/**
 * Normalise a client-supplied calendar date to the app's storage
 * convention (UTC midnight). Accepts:
 *   - a valid `Date` → its UTC calendar date,
 *   - a strict `YYYY-MM-DD` string,
 *   - a full ISO-8601 date-time string (with `Z` or an offset) → the
 *     calendar date *as written* (so `2026-03-05T00:00+05:30` is Mar 5,
 *     the day the user meant, not Mar 4 in UTC).
 * Everything else (null, numbers, booleans, loose strings) → `null`.
 */
export function normalizeDateInput(value: unknown): Date | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const y = value.getUTCFullYear();
    if (y < 1970 || y > 2200) return null;
    return utcMidnight(value);
  }
  if (typeof value !== "string") return null;
  const s = value.trim();
  if (s.length > 40) return null;
  const dateOnly = DATE_ONLY_RE.exec(s);
  if (dateOnly) {
    return strictUtcDate(
      Number(dateOnly[1]),
      Number(dateOnly[2]),
      Number(dateOnly[3]),
    );
  }
  const iso = ISO_DATETIME_RE.exec(s);
  if (iso && !Number.isNaN(Date.parse(s))) {
    return strictUtcDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }
  return null;
}

/** English short month labels by 0-based UTC month: chart axes and the
 *  bucket labels Home, Insights and reports share. */
export const MONTH_LABELS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;
