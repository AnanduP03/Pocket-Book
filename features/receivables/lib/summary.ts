import { todayInTimeZone } from "@/lib/format/date";
import type { PlainReceivable } from "@/db/repositories/receivables";
import { deriveStatus, isOverdue, outstandingPaise } from "./status";

export type ReceivablesSummary = {
  /** Total still expected back across open items. */
  outstandingPaise: number;
  /** Total money that has actually come back. */
  recoveredPaise: number;
  /** Items neither fully settled nor written off. */
  activeCount: number;
  /** Open items past their expected return date. */
  overdueCount: number;
};

export function receivablesSummary(
  items: PlainReceivable[],
  recoveredByReceivable: Map<string, number>,
  /** The user's day (todayInTimeZone). */
  now: Date = todayInTimeZone(),
): ReceivablesSummary {
  let outstanding = 0;
  let recovered = 0;
  let activeCount = 0;
  let overdueCount = 0;

  for (const r of items) {
    const rec = recoveredByReceivable.get(r.id) ?? 0;
    recovered += rec;
    const status = deriveStatus(r.principalPaise, rec, r.writtenOff);
    if (status !== "settled" && status !== "written_off") {
      activeCount += 1;
      outstanding += outstandingPaise(r.principalPaise, rec);
      if (isOverdue(r.expectedReturnDate, status, now)) overdueCount += 1;
    }
  }

  return {
    outstandingPaise: outstanding,
    recoveredPaise: recovered,
    activeCount,
    overdueCount,
  };
}
