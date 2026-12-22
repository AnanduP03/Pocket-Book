/**
 * What the Income screen shows, from the raw overview. Pure.
 */
import {
  isActiveIn,
  monthIncome,
  paydayFor,
  periodOf,
  periodStart,
  receiptFor,
  shiftPeriod,
  sourceStatus,
  type IncomeLedger,
  type LedgerReceipt,
  type LedgerSource,
  type MonthIncome,
  type PaydayRule,
  type Period,
  type SourceStatus,
} from "./ledger";

export type SourceRow = {
  source: LedgerSource;
  period: Period;
  status: SourceStatus;
};

export type MonthLine =
  | { type: "source"; source: LedgerSource; status: SourceStatus; amountPaise: number }
  | { type: "oneoff"; receipt: LedgerReceipt };

export type MonthGroup = {
  period: Period;
  income: MonthIncome;
  lines: MonthLine[];
};

export type IncomeView = {
  current: Period;
  month: MonthIncome;
  /** Payments to act on or glance at: each source's current month, plus
   *  last month's pay in arrears while it isn't recorded. */
  rows: SourceRow[];
  oneOffs: LedgerReceipt[];
  /** Up to `months` earlier months that had any income, newest first. */
  earlier: MonthGroup[];
  /** Sources that stopped before this month. */
  stopped: LedgerSource[];
  /** The soonest payday still to come for this month's pay, if any. */
  nextPayday: { date: Date; amountPaise: number } | null;
};

export function buildIncomeView(ledger: IncomeLedger, today: Date, months = 12): IncomeView {
  const current = ledger.currentPeriod;
  const rows: SourceRow[] = [];
  for (const s of ledger.sources) {
    const prev = shiftPeriod(current, -1);
    const next = shiftPeriod(current, 1);
    // Paid in arrears: last month's pay arrives this month; show it until recorded.
    if (
      s.paidFor === "previous" &&
      isActiveIn(s, prev) &&
      !receiptFor(ledger.receipts, s.id, prev)
    ) {
      rows.push({ source: s, period: prev, status: sourceStatus(s, ledger.receipts, prev, today) });
    }
    if (isActiveIn(s, current)) {
      rows.push({ source: s, period: current, status: sourceStatus(s, ledger.receipts, current, today) });
    }
    // Paid in advance: next month's pay arrives this month, so it's the one to act on.
    if (s.paidFor === "next" && isActiveIn(s, next) && periodOf(paydayFor(s, next)) <= current) {
      rows.push({ source: s, period: next, status: sourceStatus(s, ledger.receipts, next, today) });
    }
  }

  const oneOffs = ledger.receipts
    .filter((r) => r.sourceId === null && r.period === current)
    .sort((a, b) => (b.receivedDate?.getTime() ?? 0) - (a.receivedDate?.getTime() ?? 0));

  const earlier: MonthGroup[] = [];
  for (let i = 1; i <= months; i++) {
    const p = shiftPeriod(current, -i);
    const lines: MonthLine[] = [];
    for (const s of ledger.sources) {
      if (!isActiveIn(s, p)) continue;
      const status = sourceStatus(s, ledger.receipts, p, today);
      const amountPaise =
        status.kind === "received" ? status.amountPaise : status.kind === "skipped" ? 0 : "amountPaise" in status ? status.amountPaise : 0;
      lines.push({ type: "source", source: s, status, amountPaise });
    }
    for (const r of ledger.receipts) {
      if (r.sourceId === null && r.period === p) lines.push({ type: "oneoff", receipt: r });
    }
    if (lines.length) earlier.push({ period: p, income: monthIncome(ledger, p), lines });
  }

  let nextPayday: IncomeView["nextPayday"] = null;
  for (const r of rows) {
    // Only pay that counts for this month: the header pairs it with this
    // month's pending total (pay in advance for next month doesn't belong).
    if (r.period !== current) continue;
    if (r.status.kind === "upcoming" || r.status.kind === "due_today") {
      if (!nextPayday || r.status.date < nextPayday.date) {
        nextPayday = { date: r.status.date, amountPaise: r.status.amountPaise };
      }
    }
  }

  return {
    current,
    month: monthIncome(ledger, current),
    rows,
    oneOffs,
    earlier,
    stopped: ledger.sources.filter((s) => s.endPeriod !== null && s.endPeriod < current),
    nextPayday,
  };
}

export function monthLabel(p: Period, locale: string, withYear = true): string {
  return new Intl.DateTimeFormat(locale, {
    month: "long",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(periodStart(p));
}

export function shortDate(d: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(d);
}

function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
}

/** "Last working day of the month", "On the 5th of the next month", "3rd working day of the month before". */
export function paydayRule(s: PaydayRule): string {
  const base =
    s.paydayKind === "last_working_day"
      ? "Last working day"
      : s.paydayKind === "working_day"
        ? `${ordinal(s.paydayDay ?? 1)} working day`
        : `On the ${ordinal(s.paydayDay ?? 1)}`;
  const month =
    s.paidFor === "previous" ? "of the next month" : s.paidFor === "next" ? "of the month before" : "of the month";
  const weekend =
    s.paydayKind === "day" && s.weekendShift === "before"
      ? ", or the working day before"
      : s.paydayKind === "day" && s.weekendShift === "after"
        ? ", or the working day after"
        : "";
  return `${base} ${month}${weekend}`;
}

/** One line under a source's name. */
export function statusLine(status: SourceStatus, locale: string, period: Period, current: Period): string {
  const forMonth = period !== current ? ` (for ${monthLabel(period, locale, false)})` : "";
  switch (status.kind) {
    case "received":
      return status.date ? `Received ${shortDate(status.date, locale)}${forMonth}` : `Received${forMonth}`;
    case "skipped":
      return `Not coming${forMonth || " this month"}`;
    case "upcoming":
      return `Expected ${shortDate(status.date, locale)}${forMonth}`;
    case "due_today":
      return `Expected today${forMonth}`;
    case "late":
      return `${status.daysLate} ${status.daysLate === 1 ? "day" : "days"} late${forMonth}`;
    case "inactive":
      return "Not active";
  }
}


/** "January's pay · arrives Thu, 31 Dec": always names the month the pay is for. */
export function payLine(status: SourceStatus, period: Period, locale: string): string {
  const whose = `${monthLabel(period, locale, false)}\u2019s pay`;
  switch (status.kind) {
    case "received":
      return status.date ? `${whose} · arrived ${shortDate(status.date, locale)}` : `${whose} · received`;
    case "skipped":
      return `${whose} · not coming`;
    case "upcoming":
      return `${whose} · arrives ${shortDate(status.date, locale)}`;
    case "due_today":
      return `${whose} · due today`;
    case "late":
      return `${whose} · ${status.daysLate} ${status.daysLate === 1 ? "day" : "days"} late`;
    case "inactive":
      return `${whose} · not active`;
  }
}

/** A past month's line. "Early" and "late" are measured against the
 *  source's own payday, not the calendar month: salary paid in advance
 *  that lands on its usual day is simply "Arrived". */
export function pastPayLine(status: SourceStatus, period: Period, locale: string, payday?: Date): string {
  void period;
  if (status.kind === "skipped") return "Didn't come";
  if (status.kind !== "received") return "Not marked received";
  if (!status.date) return "Received";
  const when = shortDate(status.date, locale);
  if (!payday) return `Arrived ${when}`;
  const diff = Math.round((status.date.getTime() - payday.getTime()) / 86_400_000);
  if (diff < 0) return `Arrived early, ${when}`;
  if (diff > 0) return `Arrived ${diff} ${diff === 1 ? "day" : "days"} late, ${when}`;
  return `Arrived ${when}`;
}

export type RowGroups = { waiting: SourceRow[]; coming: SourceRow[]; received: SourceRow[] };

/** Split the action rows: late or due today, still to come, and done. */
export function groupRows(rows: SourceRow[]): RowGroups {
  const out: RowGroups = { waiting: [], coming: [], received: [] };
  for (const r of rows) {
    if (r.status.kind === "late" || r.status.kind === "due_today") out.waiting.push(r);
    else if (r.status.kind === "upcoming") out.coming.push(r);
    else if (r.status.kind === "received" || r.status.kind === "skipped") out.received.push(r);
  }
  out.coming.sort((a, b) =>
    "date" in a.status && "date" in b.status && a.status.date && b.status.date
      ? a.status.date.getTime() - b.status.date.getTime()
      : 0,
  );
  return out;
}

/** A full sentence for a source's timing: "Arrives on the last working day of the month before the one it's for." */
export function paydaySentence(s: PaydayRule): string {
  const day =
    s.paydayKind === "last_working_day"
      ? "the last working day"
      : s.paydayKind === "working_day"
        ? `the ${ordinal(s.paydayDay ?? 1)} working day`
        : `the ${ordinal(s.paydayDay ?? 1)}`;
  const month =
    s.paidFor === "next"
      ? "of the month before the one it\u2019s for"
      : s.paidFor === "previous"
        ? "of the month after the one it\u2019s for"
        : "of the month it\u2019s for";
  const weekend =
    s.paydayKind === "day" && s.weekendShift === "before"
      ? " (the Friday before, if that\u2019s a weekend)"
      : s.paydayKind === "day" && s.weekendShift === "after"
        ? " (the Monday after, if that\u2019s a weekend)"
        : "";
  return `Arrives on ${day} ${month}${weekend}.`;
}

export type AmountSpan = { amountPaise: number; from: Period; to: Period | null };

/** Amount history as spans, newest first: ₹65,000 Apr 2026 – now, ₹50,000 Apr 2025 – Mar 2026. */
export function amountTimeline(
  steps: { fromPeriod: Period; amountPaise: number }[],
  endPeriod: Period | null,
): AmountSpan[] {
  const asc = [...steps].sort((a, b) => (a.fromPeriod < b.fromPeriod ? -1 : 1));
  return asc
    .map((s, i) => ({
      amountPaise: s.amountPaise,
      from: s.fromPeriod,
      to: i < asc.length - 1 ? shiftPeriod(asc[i + 1]!.fromPeriod, -1) : endPeriod,
    }))
    .reverse();
}
