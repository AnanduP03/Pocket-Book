/**
 * Income as the app counts it, month by month. Pure: no DB, no clock.
 *
 * A month's income = for each regular source active that month, what was
 * received (0 if marked skipped) or, with nothing recorded yet, the
 * expected amount; plus every one-off counted toward that month.
 *
 * Expected-but-not-received money always counts for months before the
 * current one (that is what those months were planned on). For the
 * current month and later it counts only while `countExpected` is on.
 */

export type Period = string; // "YYYY-MM"

/** When in the month pay arrives: a set date, the Nth working day, or the last working day. */
export type PaydayKind = "day" | "working_day" | "last_working_day";
/** A set date that lands on a weekend: keep it, or move to the working day before / after. */
export type WeekendShift = "none" | "before" | "after";
/**
 * Which month a payment counts for, relative to the month it arrives in.
 * `same`: the month it arrives. `previous`: paid in arrears (December's
 * pay lands in January). `next`: paid in advance (January's pay lands on
 * the last working day of December).
 */
export type PaidFor = "same" | "previous" | "next";

export type PaydayRule = {
  paydayKind: PaydayKind;
  /** Day of month (1–31) for `day`, N (1–23) for `working_day`; null for last_working_day. */
  paydayDay: number | null;
  /** Only for `day`; absent means "none". */
  weekendShift?: WeekendShift | undefined;
  paidFor: PaidFor;
};

export type LedgerSource = PaydayRule & {
  id: string;
  name: string;
  amounts: { fromPeriod: Period; amountPaise: number }[];
  endPeriod: Period | null;
};

export type LedgerReceipt = {
  id: string;
  sourceId: string | null;
  kind: string | null;
  period: Period;
  status: "received" | "skipped";
  amountPaise: number;
  receivedDate: Date | null;
};

export type IncomeLedger = {
  sources: LedgerSource[];
  receipts: LedgerReceipt[];
  /** The user's current month. */
  currentPeriod: Period;
  /** Count expected regular pay before it arrives (current month on). */
  countExpected: boolean;
};

export type MonthIncome = {
  /** What free cash uses. */
  totalPaise: number;
  /** Regular pay recorded as received. */
  receivedPaise: number;
  /** Regular pay still expected, counted or not. */
  pendingPaise: number;
  /** Whether pendingPaise is inside totalPaise. */
  pendingCounted: boolean;
  oneOffPaise: number;
};

export function periodOf(d: Date): Period {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function shiftPeriod(p: Period, months: number): Period {
  const [y, m] = p.split("-").map(Number) as [number, number];
  const idx = y * 12 + (m - 1) + months;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

export function periodStart(p: Period): Date {
  const [y, m] = p.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, 1));
}

/** First month the source pays for. */
export function startPeriodOf(s: Pick<LedgerSource, "amounts">): Period {
  let min = s.amounts[0]!.fromPeriod;
  for (const a of s.amounts) if (a.fromPeriod < min) min = a.fromPeriod;
  return min;
}

export function isActiveIn(s: LedgerSource, p: Period): boolean {
  if (p < startPeriodOf(s)) return false;
  return s.endPeriod === null || p <= s.endPeriod;
}

/** The amount in force for a month: the latest step starting on or before it. */
export function expectedAmount(s: LedgerSource, p: Period): number {
  if (!isActiveIn(s, p)) return 0;
  let best: { fromPeriod: Period; amountPaise: number } | null = null;
  for (const a of s.amounts) {
    if (a.fromPeriod <= p && (!best || a.fromPeriod >= best.fromPeriod)) best = a;
  }
  return best?.amountPaise ?? 0;
}

/** Last Monday–Friday of a month (UTC midnight). */
export function lastWorkingDay(p: Period): Date {
  const start = periodStart(p);
  const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() - 1);
  return d;
}

const isWeekend = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6;

/** The Nth Monday–Friday of a month; the last one when the month has fewer. */
export function nthWorkingDay(p: Period, n: number): Date {
  const start = periodStart(p);
  const d = new Date(start);
  let count = 0;
  let last = d;
  while (d.getUTCMonth() === start.getUTCMonth()) {
    if (!isWeekend(d)) {
      count++;
      last = new Date(d);
      if (count === Math.max(1, n)) return last;
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return last;
}

/** How many months after the month it counts for a payment arrives. */
export function arrivalOffset(paidFor: PaidFor): number {
  return paidFor === "previous" ? 1 : paidFor === "next" ? -1 : 0;
}

/** The day pay for month `p` is expected to arrive. */
export function paydayFor(s: PaydayRule, p: Period): Date {
  const arrives = shiftPeriod(p, arrivalOffset(s.paidFor));
  if (s.paydayKind === "last_working_day") return lastWorkingDay(arrives);
  if (s.paydayKind === "working_day") return nthWorkingDay(arrives, s.paydayDay ?? 1);
  const start = periodStart(arrives);
  const days = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
  const day = Math.min(Math.max(s.paydayDay ?? 1, 1), days);
  const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), day));
  const step = s.weekendShift === "before" ? -1 : s.weekendShift === "after" ? 1 : 0;
  if (step !== 0) while (isWeekend(d)) d.setUTCDate(d.getUTCDate() + step);
  return d;
}

export function receiptFor(
  receipts: LedgerReceipt[],
  sourceId: string,
  p: Period,
): LedgerReceipt | undefined {
  return receipts.find((r) => r.sourceId === sourceId && r.period === p);
}

export function monthIncome(ledger: IncomeLedger, p: Period): MonthIncome {
  const pendingCounted = p < ledger.currentPeriod || ledger.countExpected;
  let received = 0;
  let pending = 0;
  for (const s of ledger.sources) {
    if (!isActiveIn(s, p)) continue;
    const r = receiptFor(ledger.receipts, s.id, p);
    if (r) {
      if (r.status === "received") received += r.amountPaise;
    } else {
      pending += expectedAmount(s, p);
    }
  }
  let oneOff = 0;
  for (const r of ledger.receipts) {
    if (r.sourceId === null && r.period === p && r.status === "received") oneOff += r.amountPaise;
  }
  return {
    totalPaise: received + oneOff + (pendingCounted ? pending : 0),
    receivedPaise: received,
    pendingPaise: pending,
    pendingCounted,
    oneOffPaise: oneOff,
  };
}

/** Free-cash income for the month starting at `monthStart` (UTC 1st). */
export function incomeForMonth(ledger: IncomeLedger, monthStart: Date): number {
  return monthIncome(ledger, periodOf(monthStart)).totalPaise;
}

export type SourceStatus =
  | { kind: "received"; amountPaise: number; date: Date | null }
  | { kind: "skipped" }
  | { kind: "upcoming"; date: Date; amountPaise: number }
  | { kind: "due_today"; date: Date; amountPaise: number }
  | { kind: "late"; date: Date; amountPaise: number; daysLate: number }
  | { kind: "inactive" };

const DAY_MS = 86_400_000;

/** Where a source stands for month `p`, as of `today` (the user's day, UTC midnight). */
export function sourceStatus(
  s: LedgerSource,
  receipts: LedgerReceipt[],
  p: Period,
  today: Date,
): SourceStatus {
  if (!isActiveIn(s, p)) return { kind: "inactive" };
  const r = receiptFor(receipts, s.id, p);
  if (r) {
    return r.status === "skipped"
      ? { kind: "skipped" }
      : { kind: "received", amountPaise: r.amountPaise, date: r.receivedDate };
  }
  const date = paydayFor(s, p);
  const amountPaise = expectedAmount(s, p);
  const diff = Math.round((today.getTime() - date.getTime()) / DAY_MS);
  if (diff < 0) return { kind: "upcoming", date, amountPaise };
  if (diff === 0) return { kind: "due_today", date, amountPaise };
  return { kind: "late", date, amountPaise, daysLate: diff };
}

/** Average received over the last `months` months before `p` that have a receipt. */
export function averageReceived(
  s: LedgerSource,
  receipts: LedgerReceipt[],
  p: Period,
  months = 6,
): number | null {
  const vals: number[] = [];
  for (let i = 1; i <= months; i++) {
    const r = receiptFor(receipts, s.id, shiftPeriod(p, -i));
    if (r && r.status === "received") vals.push(r.amountPaise);
  }
  if (vals.length < 2) return null;
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

/**
 * The old model (one figure; the newest entry dated on or before a month's
 * end held for that month) as one source's amount steps. Within a month
 * the newest entry wins, exactly as before, so every month resolves to the
 * same figure.
 */
export function legacyEntriesToSteps(
  entries: { amountPaise: number; effectiveDate: Date; createdAt?: Date | null }[],
): { fromPeriod: Period; amountPaise: number }[] {
  const byPeriod = new Map<Period, { amountPaise: number; t: number; c: number }>();
  for (const e of entries) {
    const p = periodOf(new Date(e.effectiveDate));
    const t = new Date(e.effectiveDate).getTime();
    const c = e.createdAt ? new Date(e.createdAt).getTime() : 0;
    const cur = byPeriod.get(p);
    if (!cur || t > cur.t || (t === cur.t && c > cur.c)) byPeriod.set(p, { amountPaise: e.amountPaise, t, c });
  }
  return [...byPeriod.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([fromPeriod, v]) => ({ fromPeriod, amountPaise: v.amountPaise }));
}
