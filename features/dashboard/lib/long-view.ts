/**
 * Longer-range series for Insights: savings balance over twelve months and
 * everyday spending this year against last. Pure; the query passes rows.
 */

import { MONTH_LABELS_SHORT as MONTHS } from "@/lib/format/date";

export type SavingsPoint = {
  label: string;
  /** Balance at the end of the month (or today, for the current month). */
  balancePaise: number;
  partial: boolean;
};

/**
 * Balance at the end of each of the last `count` months: the sum of every
 * entry dated before the next month starts. Entries after today (none
 * should exist) are ignored so "now" never shows future money.
 */
export function savingsBalanceByMonth(
  entries: { amountPaise: number; effectiveDate: Date }[],
  today: Date,
  count = 12,
): SavingsPoint[] {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  const dayAfterToday = Date.UTC(y, m, today.getUTCDate() + 1);
  const ends: number[] = [];
  for (let i = count - 1; i >= 0; i--) {
    ends.push(i === 0 ? dayAfterToday : Date.UTC(y, m - i + 1, 1));
  }
  const sorted = entries
    .map((e) => ({ t: new Date(e.effectiveDate).getTime(), a: e.amountPaise }))
    .filter((e) => e.t < dayAfterToday)
    .sort((a, b) => a.t - b.t);
  const out: SavingsPoint[] = [];
  let k = 0;
  let running = 0;
  ends.forEach((end, idx) => {
    while (k < sorted.length && sorted[k]!.t < end) running += sorted[k++]!.a;
    const monthIndex = new Date(Date.UTC(y, m - (count - 1 - idx), 1)).getUTCMonth();
    out.push({ label: MONTHS[monthIndex]!, balancePaise: running, partial: idx === count - 1 });
  });
  return out;
}

export type YoyPoint = {
  label: string;
  /** null for months that haven't happened yet. */
  thisYearPaise: number | null;
  /** null when there's no data at all for last year (new user). */
  lastYearPaise: number | null;
  partial: boolean;
};

/** January → December: this year's everyday spend beside last year's. */
export function yearOverYear(
  totals: { year: number; month: number; totalPaise: number }[],
  today: Date,
): {
  points: YoyPoint[];
  thisYtdPaise: number;
  lastYtdPaise: number | null;
  /** Like-for-like: only finished months with spending logged in both
   *  years, so a partly-tracked last year can't produce "+998 %" and a
   *  half-finished month isn't set against a whole one. */
  comparable: { months: number; thisPaise: number; lastPaise: number };
} {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  const sum = new Map<string, number>();
  let anyLastYear = false;
  for (const t of totals) {
    if (t.year === y - 1) anyLastYear = true;
    const k = `${t.year}:${t.month}`;
    sum.set(k, (sum.get(k) ?? 0) + t.totalPaise);
  }
  const get = (year: number, month: number) => sum.get(`${year}:${month}`) ?? 0;
  const points: YoyPoint[] = MONTHS.map((label, i) => ({
    label,
    thisYearPaise: i <= m ? get(y, i) : null,
    lastYearPaise: anyLastYear ? get(y - 1, i) : null,
    partial: i === m,
  }));
  let thisYtd = 0;
  let lastYtd = 0;
  const comparable = { months: 0, thisPaise: 0, lastPaise: 0 };
  for (let i = 0; i <= m; i++) {
    thisYtd += get(y, i);
    lastYtd += get(y - 1, i);
    if (i < m && get(y, i) > 0 && get(y - 1, i) > 0) {
      comparable.months++;
      comparable.thisPaise += get(y, i);
      comparable.lastPaise += get(y - 1, i);
    }
  }
  return { points, thisYtdPaise: thisYtd, lastYtdPaise: anyLastYear ? lastYtd : null, comparable };
}
