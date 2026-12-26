import "server-only";
import { listFixed } from "@/db/repositories/fixed";
import { bulkRecordPayments } from "@/db/repositories/payments";
import { todayInTimeZone } from "@/lib/format/date";
import { autoDebitsToSettle } from "../lib/auto-settle";

export const AUTO_SETTLE_NOTE = "Auto-debit";

/**
 * Records this cycle's payment for every due auto-debit bill, dated on its
 * due date. Idempotent: the per-cycle unique index (and the existing-row
 * check in bulkRecordPayments) make concurrent or repeated calls no-ops,
 * so it is safe to run on every Home / Bills load. Never throws: a failure
 * here must not take the page down, the bills just stay "due".
 */
export async function settleDueAutoDebits(
  userId: string,
  today: Date,
  timeZone: string,
): Promise<number> {
  try {
    const items = autoDebitsToSettle(
      await listFixed(userId, { activeOnly: true }),
      today,
      (f) => todayInTimeZone(timeZone, new Date(f.createdAt)),
    );
    if (items.length === 0) return 0;
    // One write per due date so each payment is dated on its own cycle.
    const byDay = new Map<number, typeof items>();
    for (const it of items) {
      const k = it.cycleStart.getTime();
      byDay.set(k, [...(byDay.get(k) ?? []), it]);
    }
    let settled = 0;
    for (const [day, group] of byDay) {
      const { inserted } = await bulkRecordPayments(
        userId,
        group.map((it) => ({ ...it, note: AUTO_SETTLE_NOTE })),
        new Date(day),
      );
      settled += inserted;
    }
    return settled;
  } catch (err) {
    console.error("[auto-settle] failed", err);
    return 0;
  }
}
