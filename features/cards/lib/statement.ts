/**
 * Credit card statements. Pure; dates are UTC midnight.
 *
 * A card closes a statement on the same day every month (clamped to the
 * month's last day, so "31" closes on 30 Apr and 28/29 Feb). A spend
 * belongs to the first statement that closes on or after its date, and
 * each statement is due `dueDays` after it closes.
 *
 * Spending still counts in the month it happened (budgets, free cash);
 * statements only say when that money leaves the bank.
 */

export type CardRule = { statementDay: number; dueDays: number };

export type Statement = {
  /** The day after the previous statement closed. */
  opensOn: Date;
  closesOn: Date;
  dueOn: Date;
};

export type CardSpend = { date: Date; amountPaise: number };

export type CardPaymentMark = {
  /** Identifies the statement it pays (its closing date). */
  closesOn: Date;
  amountPaise: number;
  paidOn: Date;
};

/** What's saved about a statement: the bank's bill amount, its payment, or both. */
export type StatementRecord = {
  closesOn: Date;
  billedPaise: number | null;
  amountPaise: number | null;
  paidOn: Date | null;
};

export type StatementStatus =
  /** Still collecting spends. */
  | "open"
  /** Closed, not paid, due date not passed. */
  | "due"
  | "overdue"
  | "paid"
  | "paid_late"
  /** Closed with nothing logged and no bill amount entered: may well be
   *  owed, so it's shown and reminded about, never treated as zero. */
  | "unknown"
  /** Closed, and the bill amount entered is zero. */
  | "empty";

export type StatementView = Statement & {
  /** The bank's bill amount when entered, otherwise what's logged. */
  totalPaise: number;
  /** Logged in Pocketbook as charged to this statement. */
  loggedPaise: number;
  /** The bill amount the user entered, if any. */
  billedPaise: number | null;
  payment: CardPaymentMark | null;
  status: StatementStatus;
  /** Days from today to the due date (negative once past). */
  daysToDue: number;
};

const DAY = 86_400_000;
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
const dayKey = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/** The statement closing date in a given month (0-based month; may overflow). */
export function closingDate(statementDay: number, year: number, month: number): Date {
  const first = utc(year, month, 1);
  const y = first.getUTCFullYear();
  const m = first.getUTCMonth();
  return utc(y, m, Math.min(statementDay, daysIn(y, m)));
}

function statementClosingIn(rule: CardRule, y: number, m: number): Statement {
  const closesOn = closingDate(rule.statementDay, y, m);
  const prev = closingDate(rule.statementDay, y, m - 1);
  return { opensOn: addDays(prev, 1), closesOn, dueOn: addDays(closesOn, rule.dueDays) };
}

/**
 * Where a statement's closing date moves when the card's statement day
 * changes, so its "paid" mark stays with the same bill: the new closing
 * date nearest the old one (28 Nov → 2 Dec, not 2 Nov). The month shift
 * depends only on the two days, so two statements never land on one date.
 */
export function movedClosingDate(oldClose: Date, oldDay: number, newDay: number): Date {
  const shift = newDay - oldDay > 15 ? -1 : newDay - oldDay < -15 ? 1 : 0;
  return closingDate(newDay, oldClose.getUTCFullYear(), oldClose.getUTCMonth() + shift);
}

/** The statement a spend on `date` lands on. */
export function statementFor(rule: CardRule, date: Date): Statement {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  const thisMonth = closingDate(rule.statementDay, y, m);
  return dayKey(date) <= thisMonth.getTime()
    ? statementClosingIn(rule, y, m)
    : statementClosingIn(rule, y, m + 1);
}

/** Days until a spend made on `date` has to be paid (its due date). */
export function daysToPay(rule: CardRule, date: Date): number {
  return Math.round((statementFor(rule, date).dueOn.getTime() - dayKey(date)) / DAY);
}

export function statementStatus(
  s: Statement,
  totalPaise: number,
  payment: CardPaymentMark | null,
  today: Date,
  billedPaise: number | null = null,
): StatementStatus {
  const t = dayKey(today);
  if (t <= s.closesOn.getTime()) return "open";
  if (payment) return dayKey(payment.paidOn) > s.dueOn.getTime() ? "paid_late" : "paid";
  if (totalPaise <= 0) return billedPaise === null ? "unknown" : "empty";
  return t > s.dueOn.getTime() ? "overdue" : "due";
}

/**
 * The open statement and the `back` statements before it, newest first,
 * each with what's on it and whether it was paid. Statements already past
 * due when the card was added (`addedOn`) are left out: they were settled
 * before Pocketbook knew the card, so they can't be called overdue.
 */
export function cardStatements(
  rule: CardRule,
  spends: readonly CardSpend[],
  records: readonly StatementRecord[],
  today: Date,
  back = 3,
  addedOn?: Date,
): StatementView[] {
  const current = statementFor(rule, today);
  const cy = current.closesOn.getUTCFullYear();
  const cm = current.closesOn.getUTCMonth();
  const out: StatementView[] = [];
  for (let i = 0; i <= back; i++) {
    const s = statementClosingIn(rule, cy, cm - i);
    if (i > 0 && addedOn && s.dueOn.getTime() < dayKey(addedOn)) break;
    const from = s.opensOn.getTime();
    const to = s.closesOn.getTime();
    let logged = 0;
    for (const sp of spends) {
      const k = dayKey(sp.date);
      if (k >= from && k <= to) logged += sp.amountPaise;
    }
    const rec = records.find((r) => dayKey(r.closesOn) === to);
    const billedPaise = rec?.billedPaise ?? null;
    const total = billedPaise ?? logged;
    const payment =
      rec && rec.paidOn && rec.amountPaise !== null
        ? { closesOn: rec.closesOn, amountPaise: rec.amountPaise, paidOn: rec.paidOn }
        : null;
    out.push({
      ...s,
      totalPaise: total,
      loggedPaise: logged,
      billedPaise,
      payment,
      status: statementStatus(s, total, payment, today, billedPaise),
      daysToDue: Math.round((s.dueOn.getTime() - dayKey(today)) / DAY),
    });
  }
  return out;
}

/** Closed statements not yet paid: what you owe now. */
export function unpaidTotal(statements: readonly StatementView[]): number {
  return statements
    .filter((s) => s.status === "due" || s.status === "overdue")
    .reduce((sum, s) => sum + s.totalPaise, 0);
}

/**
 * Among several cards, the one that gives a spend made today the longest
 * time before it's due (its statement closed most recently). Null with
 * fewer than two cards, or when they tie.
 */
export function bestCardToday<T extends CardRule & { id: string }>(
  cards: readonly T[],
  today: Date,
): { card: T; days: number } | null {
  if (cards.length < 2) return null;
  const ranked = cards
    .map((card) => ({ card, days: daysToPay(card, today) }))
    .sort((a, b) => b.days - a.days);
  return ranked[0]!.days > ranked[1]!.days ? ranked[0]! : null;
}

/**
 * The statements worth listing: the open one, the latest closed one
 * whatever its state (so its amount can be entered), and older ones that
 * have something on them.
 */
export function statementsToShow(statements: readonly StatementView[]): StatementView[] {
  return statements.filter((s, i) => i <= 1 || (s.status !== "empty" && s.status !== "unknown"));
}

/** The latest generated bill, when it has no amount yet and isn't past due. */
export function awaitingAmount(statements: readonly StatementView[]): StatementView | null {
  const s = statements[1];
  return s && s.status === "unknown" && s.daysToDue >= 0 ? s : null;
}
