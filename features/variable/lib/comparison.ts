/**
 * Which earlier window a spending range is compared with, and how many of
 * its days have actually passed. Pure and isomorphic. Dates are UTC
 * midnight calendar days; `end` is inclusive.
 *
 * - Whole calendar months (1st → last day): compared with the same number
 *   of months before. While the range is still running, only the days so
 *   far are compared: 1–22 Dec against 1–22 Nov ("this point last month"),
 *   never against all of November.
 * - Any other range: the same number of days immediately before, counting
 *   only the days that have passed.
 * - A range that hasn't started yet has nothing to compare.
 */

const DAY = 86_400_000;

export type Comparison = {
  priorStart: Date;
  priorEnd: Date;
  /** month_to_date: same days of the earlier month(s), range still running. */
  kind: "month_to_date" | "months" | "days";
  /** Months in the range (whole-month ranges), else 0. */
  months: number;
  /** Days in the earlier window. */
  priorDays: number;
};

export type RangeProgress = {
  /** Days of the range that have passed, today included (≥ 1). */
  elapsedDays: number;
  /** The range runs past today. */
  running: boolean;
  comparison: Comparison | null;
};

const day = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
const lastOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

export function rangeProgress(start: Date, end: Date, today: Date): RangeProgress {
  const s = day(start);
  const e = day(end);
  const t = day(today);
  if (e < s || t < s) return { elapsedDays: Math.max(1, Math.round((e - s) / DAY) + 1), running: t < s, comparison: null };
  const running = t < e;
  const upTo = running ? t : e;
  const elapsedDays = Math.round((upTo - s) / DAY) + 1;

  const sd = new Date(s);
  const ed = new Date(e);
  const wholeMonths =
    sd.getUTCDate() === 1 && ed.getUTCDate() === lastOfMonth(ed.getUTCFullYear(), ed.getUTCMonth());
  if (wholeMonths) {
    const months =
      (ed.getUTCFullYear() - sd.getUTCFullYear()) * 12 + (ed.getUTCMonth() - sd.getUTCMonth()) + 1;
    const priorStart = Date.UTC(sd.getUTCFullYear(), sd.getUTCMonth() - months, 1);
    const windowEnd = s - DAY;
    const priorEnd = running ? Math.min(priorStart + (elapsedDays - 1) * DAY, windowEnd) : windowEnd;
    return {
      elapsedDays,
      running,
      comparison: {
        priorStart: new Date(priorStart),
        priorEnd: new Date(priorEnd),
        kind: running ? "month_to_date" : "months",
        months,
        priorDays: Math.round((priorEnd - priorStart) / DAY) + 1,
      },
    };
  }
  const priorEnd = s - DAY;
  const priorStart = priorEnd - (elapsedDays - 1) * DAY;
  return {
    elapsedDays,
    running,
    comparison: {
      priorStart: new Date(priorStart),
      priorEnd: new Date(priorEnd),
      kind: "days",
      months: 0,
      priorDays: elapsedDays,
    },
  };
}

/** "this point last month", "last month", "the 7 days before"… */
export function comparisonPhrase(c: Comparison): string {
  if (c.kind === "month_to_date") return c.months === 1 ? "this point last month" : "the same point before";
  if (c.kind === "months") return c.months === 1 ? "the month before" : `the ${c.months} months before`;
  return c.priorDays === 1 ? "the day before" : `the ${c.priorDays} days before`;
}
