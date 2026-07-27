export type BucketUnit = "day" | "week" | "month";

export type BucketBoundaries = {
  unit: BucketUnit;
  buckets: Date[];
};

const DAY_MS = 86_400_000;

function utcMidnight(d: Date): Date {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
}

function isoMondayOnOrBefore(d: Date): Date {
  const mid = utcMidnight(d);
  // getUTCDay: Sunday=0, Monday=1, …, Saturday=6.
  // ISO week starts Monday; shift so Monday=0 by mapping 0→6, else n-1.
  const dow = mid.getUTCDay();
  const daysBack = dow === 0 ? 6 : dow - 1;
  return new Date(mid.getTime() - daysBack * DAY_MS);
}

function startOfMonth(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

function addMonths(d: Date, n: number): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
}

/**
 * Given a filter's (start, end) window, decide which time unit the chart
 * should bucket by and enumerate every bucket boundary between them.
 * The returned `buckets` array is what the client feeds to recharts;
 * `unit` is what the server passes to Mongo's `$dateTrunc`.
 *
 * Zero-value buckets are represented by their boundary Date; the caller
 * merges them with the aggregation's sparse output so gaps in spending
 * still render as bars of height 0 rather than disappearing.
 *
 * Rules:
 *   - span ≤ 14 days → day-per-bucket
 *   - 15 – 365 days → week-per-bucket (ISO Monday alignment)
 *   - > 365 days   → month-per-bucket
 *
 * Callers using "All time" (unbounded) resolve the earliest-date first
 * and pass it as `start` — this helper never sees a null bound.
 */
export function bucketBoundaries(start: Date, end: Date): BucketBoundaries {
  const s = utcMidnight(start);
  const e = utcMidnight(end);
  if (e.getTime() < s.getTime()) return { unit: "day", buckets: [] };

  const spanDays = Math.round((e.getTime() - s.getTime()) / DAY_MS) + 1;

  if (spanDays <= 14) {
    const buckets: Date[] = [];
    for (let t = s.getTime(); t <= e.getTime(); t += DAY_MS) {
      buckets.push(new Date(t));
    }
    return { unit: "day", buckets };
  }

  if (spanDays <= 365) {
    const buckets: Date[] = [];
    const first = isoMondayOnOrBefore(s);
    for (let t = first.getTime(); t <= e.getTime(); t += 7 * DAY_MS) {
      buckets.push(new Date(t));
    }
    return { unit: "week", buckets };
  }

  const buckets: Date[] = [];
  let cur = startOfMonth(s);
  while (cur.getTime() <= e.getTime()) {
    buckets.push(cur);
    cur = addMonths(cur, 1);
  }
  return { unit: "month", buckets };
}
