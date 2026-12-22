/**
 * What the Income screen shows, from the raw overview. Pure.
 */
import {
  isActiveIn,
  monthIncome,
  periodStart,
  receiptFor,
  shiftPeriod,
  sourceStatus,
  type IncomeLedger,
  type LedgerReceipt,
  type LedgerSource,
  type MonthIncome,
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
  /** The soonest payday still to come this month, if any. */
  nextPayday: { date: Date; amountPaise: number } | null;
};

export function buildIncomeView(ledger: IncomeLedger, today: Date, months = 12): IncomeView {
  const current = ledger.currentPeriod;
  const rows: SourceRow[] = [];
  for (const s of ledger.sources) {
    const prev = shiftPeriod(current, -1);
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

/** "Last working day", "On the 5th", "+ of the next month" for pay in arrears. */
export function paydayRule(s: Pick<LedgerSource, "paydayKind" | "paydayDay" | "paidFor">): string {
  const base = s.paydayKind === "last_working_day" ? "Last working day" : `On the ${ordinal(s.paydayDay ?? 1)}`;
  return s.paidFor === "previous" ? `${base} of the next month` : `${base} of the month`;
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

