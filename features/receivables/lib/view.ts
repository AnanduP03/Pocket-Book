/**
 * Ordering and wording for the Owed to you list. Pure.
 */
import { deriveStatus, isOverdue, outstandingPaise, type ReceivableStatus } from "./status";

type Item = {
  id: string;
  principalPaise: number;
  writtenOff: boolean;
  dateOut: Date;
  expectedReturnDate: Date | null;
};

export type ReceivableRow<T extends Item> = {
  item: T;
  recoveredPaise: number;
  outstandingPaise: number;
  status: ReceivableStatus;
  overdue: boolean;
  /** Whole days until the due date (negative when late); null with no date. */
  daysToDue: number | null;
};

const DAY = 86_400_000;

export function toRows<T extends Item>(items: T[], recovered: Record<string, number>, today: Date): {
  open: ReceivableRow<T>[];
  closed: ReceivableRow<T>[];
} {
  const rows = items.map((item) => {
    const rec = recovered[item.id] ?? 0;
    const status = deriveStatus(item.principalPaise, rec, item.writtenOff);
    const due = item.expectedReturnDate ? new Date(item.expectedReturnDate) : null;
    return {
      item,
      recoveredPaise: rec,
      outstandingPaise: outstandingPaise(item.principalPaise, rec),
      status,
      overdue: isOverdue(due, status, today),
      daysToDue: due ? Math.round((due.getTime() - today.getTime()) / DAY) : null,
    };
  });
  const open = rows
    .filter((r) => r.status === "outstanding" || r.status === "partial")
    // Soonest due first (late items are most negative); undated last, newest first.
    .sort((a, b) => {
      if (a.daysToDue !== null && b.daysToDue !== null) return a.daysToDue - b.daysToDue;
      if (a.daysToDue !== null) return -1;
      if (b.daysToDue !== null) return 1;
      return new Date(b.item.dateOut).getTime() - new Date(a.item.dateOut).getTime();
    });
  const closed = rows
    .filter((r) => r.status === "settled" || r.status === "written_off")
    .sort((a, b) => new Date(b.item.dateOut).getTime() - new Date(a.item.dateOut).getTime());
  return { open, closed };
}

/** "Due today", "Due in 5 days", "3 days late", "Due 14 Feb" (over a month out). */
export function dueLine(daysToDue: number | null, due: Date | null, locale: string): string | null {
  if (daysToDue === null || !due) return null;
  if (daysToDue === 0) return "Due today";
  if (daysToDue === 1) return "Due tomorrow";
  if (daysToDue < 0) return `${-daysToDue} ${daysToDue === -1 ? "day" : "days"} late`;
  if (daysToDue <= 30) return `Due in ${daysToDue} days`;
  return `Due ${new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(due)}`;
}

/** A friendly nudge the user can send themselves. */
export function reminderText(args: {
  name: string;
  outstanding: string;
  purpose: string | null;
  type: string;
}): string {
  const first = args.name.trim().split(/\s+/)[0] ?? args.name;
  const what =
    args.type === "deposit"
      ? `the deposit${args.purpose ? ` (${args.purpose})` : ""}`
      : args.purpose
        ? `the ${args.outstanding} for ${args.purpose}`
        : `the ${args.outstanding}`;
  return `Hi ${first}, just a gentle reminder about ${what}. Whenever it suits you. Thanks!`;
}
