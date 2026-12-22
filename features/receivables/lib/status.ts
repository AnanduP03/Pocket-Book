import { todayInTimeZone, utcMidnight } from "@/lib/format/date";

export type ReceivableStatus =
  | "outstanding"
  | "partial"
  | "settled"
  | "written_off";

/** Amount still expected back — never negative. */
export function outstandingPaise(
  principalPaise: number,
  recoveredPaise: number,
): number {
  return Math.max(0, principalPaise - recoveredPaise);
}

export function deriveStatus(
  principalPaise: number,
  recoveredPaise: number,
  writtenOff: boolean,
): ReceivableStatus {
  if (writtenOff) return "written_off";
  if (recoveredPaise >= principalPaise) return "settled";
  if (recoveredPaise > 0) return "partial";
  return "outstanding";
}

/** Past its expected return date and still open (not settled / written off). */
/**
 * Overdue from the day *after* the expected date. Compares calendar days:
 * `today` is the user's day as UTC midnight (todayInTimeZone). Comparing
 * against the current instant made a loan due today "overdue" from 00:00
 * UTC (05:30 in India) on its due date.
 */
export function isOverdue(
  expectedReturnDate: Date | null,
  status: ReceivableStatus,
  today: Date = todayInTimeZone(),
): boolean {
  if (!expectedReturnDate) return false;
  if (status === "settled" || status === "written_off") return false;
  return utcMidnight(new Date(expectedReturnDate)).getTime() < utcMidnight(today).getTime();
}
