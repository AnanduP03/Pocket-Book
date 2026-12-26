import "server-only";
import { listCards } from "@/db/repositories/cards";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import { listPaymentsAttributedToRange } from "@/db/repositories/payments";
import { addUtcDays, todayInTimeZone } from "@/lib/format/date";
import { lapsedCycles, missedCycles, type MissedPayment } from "../lib/missed-cycles";

/**
 * Payments from earlier cycles that were never recorded, newest first. Reads
 * nothing when no bill has a finished cycle to check.
 */
export async function loadMissedPayments(
  userId: string,
  items: readonly PlainFixedExpense[],
  timeZone: string,
): Promise<MissedPayment[]> {
  const today = todayInTimeZone(timeZone);
  const createdDay = (f: PlainFixedExpense) =>
    todayInTimeZone(timeZone, new Date(f.createdAt));
  const starts = items.flatMap((f) =>
    lapsedCycles(f, today, createdDay(f)).map((c) => c.start.getTime()),
  );
  if (starts.length === 0) return [];
  const payments = await listPaymentsAttributedToRange(
    userId,
    new Date(Math.min(...starts)),
    addUtcDays(today, 1),
  );
  const found = items.flatMap((f) =>
    missedCycles(f, payments, today, createdDay(f)).map((c) => ({ f, start: c.start })),
  );
  if (found.length === 0) return [];
  const cards = found.some(({ f }) => f.cardId)
    ? await listCards(userId, { includeArchived: true })
    : [];
  const cardName = new Map(cards.map((c) => [c.id, c.name]));
  return found
    .map(({ f, start }) => ({
      fixedExpenseId: f.id,
      name: f.name,
      cycleStart: start,
      amountPaise: f.amountPaise,
      cardName: f.cardId ? (cardName.get(f.cardId) ?? null) : null,
    }))
    .sort((a, b) => b.cycleStart.getTime() - a.cycleStart.getTime());
}
