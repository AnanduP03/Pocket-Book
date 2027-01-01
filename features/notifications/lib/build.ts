/**
 * In-app notifications, derived (never stored) from the same data as Home,
 * so they can't go stale or duplicate across devices. Pure.
 *
 * Each id encodes the thing *and* the occasion (bill + due date, budget +
 * month + state, spend id), so dismissing one hides it until something new
 * happens: the next cycle, a worse budget state, another unusual spend.
 */

export type NotificationPrefs = {
  /** Remind this many days before a bill is due; 0 = no reminders. */
  billDaysBefore: number;
  budgets: boolean;
  unusual: boolean;
};

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  billDaysBefore: 3,
  budgets: true,
  unusual: true,
};

export type NotificationTone = "info" | "warning" | "success";

export type AppNotification = {
  id: string;
  tone: NotificationTone;
  title: string;
  detail: string;
  href: string;
};

export type NotificationInput = {
  prefs: NotificationPrefs;
  /** Bills not yet paid whose cycle has started (overdue / due today). */
  dueNow: { id: string; name: string; amountPaise: number; dueDate: string }[];
  /** Next renewals after today, soonest first. */
  upcoming: { id: string; name: string; amountPaise: number; dueDate: string; daysAway: number; autoDebit: boolean }[];
  budgets: { categoryId: string; name: string; state: "under" | "watch" | "over"; remainingPaise: number; period: "month" | "year" }[];
  unusual: { id: string; title: string; why: string }[];
  /** Closed card statements not yet paid (optional: absent = none). */
  cardStatements?: {
    cardId: string;
    name: string;
    /** ISO date the statement closed. */
    closesOn: string;
    /** Null: the bill is out but its amount hasn't been entered. */
    amountPaise: number | null;
    /** Days to the due date; negative once past. */
    daysToDue: number;
  }[];
  /** API tokens with an expiry date (optional: absent = none). */
  tokens?: { id: string; name: string; daysLeft: number }[];
  /** "YYYY-MM" of the user's current month (budget ids). */
  monthKey: string;
  format: (paise: number) => string;
};

export const MAX_NOTIFICATIONS = 8;
/** Warn this long before a token expires, and for as long after. */
const TOKEN_WARN_DAYS = 7;

export function buildNotifications(input: NotificationInput): AppNotification[] {
  const { prefs, format } = input;
  const out: AppNotification[] = [];

  if (prefs.billDaysBefore > 0) {
    if (input.dueNow.length > 0) {
      const total = input.dueNow.reduce((s, b) => s + b.amountPaise, 0);
      const n = input.dueNow.length;
      out.push({
        // One summary, keyed on the set of bills, instead of one per bill.
        id: `due-${input.dueNow.map((b) => `${b.id}@${b.dueDate.slice(0, 10)}`).sort().join(",")}`,
        tone: "warning",
        title: n === 1 ? `${input.dueNow[0]!.name} is due now` : `${n} bills due now`,
        detail: `${format(total)} to pay. Mark ${n === 1 ? "it" : "them"} paid once you have.`,
        href: "/fixed",
      });
    }
    for (const b of input.upcoming) {
      if (b.daysAway > prefs.billDaysBefore) continue;
      out.push({
        id: `bill-${b.id}@${b.dueDate.slice(0, 10)}`,
        tone: "info",
        title: `${b.name} is due ${b.daysAway === 1 ? "tomorrow" : `in ${b.daysAway} days`}`,
        detail: `${format(b.amountPaise)}${b.autoDebit ? ", auto-debit: it'll be marked paid on the day" : ""}.`,
        href: `/fixed?q=${encodeURIComponent(b.name)}`,
      });
    }
  }

  if (prefs.billDaysBefore > 0) {
    // Card statements: once when it comes out, again as the due date nears
    // (same lead time as bills), and when it's overdue. Each stage has its
    // own id, so dismissing one doesn't hide the next.
    for (const c of input.cardStatements ?? []) {
      const key = `card-${c.cardId}@${c.closesOn.slice(0, 10)}`;
      if (c.daysToDue < 0) {
        // Can't call a bill overdue without knowing there was one.
        if (c.amountPaise === null) continue;
        out.push({
          id: `${key}-overdue`,
          tone: "warning",
          title: `${c.name} bill is overdue`,
          detail: `${format(c.amountPaise)} was due ${-c.daysToDue === 1 ? "yesterday" : `${-c.daysToDue} days ago`}. Mark it paid once you have.`,
          href: "/cards",
        });
      } else if (c.daysToDue <= prefs.billDaysBefore) {
        out.push({
          id: `${key}-soon`,
          tone: "warning",
          title: `${c.name} bill is due ${c.daysToDue === 0 ? "today" : c.daysToDue === 1 ? "tomorrow" : `in ${c.daysToDue} days`}`,
          detail:
            c.amountPaise === null
              ? "Enter the bill amount, or 0 if there's nothing to pay."
              : `${format(c.amountPaise)} to pay.`,
          href: "/cards",
        });
      } else {
        out.push({
          id: `${key}-out`,
          tone: "info",
          title: `${c.name} bill is out`,
          detail:
            c.amountPaise === null
              ? `Due in ${c.daysToDue} days. Enter the amount to keep track of it.`
              : `${format(c.amountPaise)}, due in ${c.daysToDue} days.`,
          href: "/cards",
        });
      }
    }
  }

  // Otherwise a Shortcut using the token just stops working one day.
  for (const t of input.tokens ?? []) {
    if (t.daysLeft > TOKEN_WARN_DAYS || t.daysLeft < -TOKEN_WARN_DAYS) continue;
    const expired = t.daysLeft < 0;
    out.push({
      id: `token-${t.id}-${expired ? "expired" : "soon"}`,
      tone: "warning",
      title: expired
        ? `${t.name} has stopped working`
        : `${t.name} stops working ${t.daysLeft === 0 ? "today" : t.daysLeft === 1 ? "tomorrow" : `in ${t.daysLeft} days`}`,
      detail: `Its token ${expired ? "has expired" : "is about to expire"}. Make a new one in Settings.`,
      href: "/settings/developer",
    });
  }

  if (prefs.budgets) {
    for (const b of input.budgets) {
      if (b.state === "under") continue;
      const span = b.period === "year" ? "this year" : "this month";
      out.push({
        id: `budget-${b.categoryId}-${b.period === "year" ? input.monthKey.slice(0, 4) : input.monthKey}-${b.state}`,
        tone: "warning",
        title:
          b.state === "over"
            ? `${b.name} is over budget`
            : `${b.name} is close to its budget`,
        detail:
          b.state === "over"
            ? `${format(-b.remainingPaise)} over ${span}.`
            : `${format(b.remainingPaise)} left ${span}.`,
        href: "/budgets",
      });
    }
  }

  if (prefs.unusual) {
    for (const u of input.unusual) {
      out.push({ id: u.id, tone: "info", title: u.title, detail: u.why, href: "/dashboard/insights" });
    }
  }

  // Warnings first, then the rest in the order built (due soonest first).
  const rank: Record<NotificationTone, number> = { warning: 0, info: 1, success: 2 };
  const seen = new Set<string>();
  return out
    .filter((n) => (seen.has(n.id) ? false : (seen.add(n.id), true)))
    .map((n, i) => ({ n, i }))
    .sort((a, b) => rank[a.n.tone] - rank[b.n.tone] || a.i - b.i)
    .slice(0, MAX_NOTIFICATIONS)
    .map((x) => x.n);
}
