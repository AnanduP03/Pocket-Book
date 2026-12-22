import "server-only";
import { listFixed } from "@/db/repositories/fixed";
import { loadIncomeLedger } from "@/db/repositories/income";
import { incomeForMonth } from "@/features/income/lib/ledger";
import { listPaymentsAttributedToRange } from "@/db/repositories/payments";
import { getSavingsBalance, hasMonthCover, hasMonthSurplus } from "@/db/repositories/savings";
import { sumVariableInRange } from "@/db/repositories/variable";
import { fixedSpendForMonth } from "@/features/fixed/lib/fixed-spend";
import {
  buildPendingSweep,
  buildShortfallHint,
  daysElapsedIn,
  monthWindowUtc,
  projectedFreeCash,
  type MonthFigures,
  type MonthWindow,
  type PendingSweep,
  type ShortfallHint,
} from "@/features/savings/lib/month-surplus";

/**
 * Server-side month figures for one calendar month, computed from the
 * database only (never from client input). Same pure math as the
 * dashboard (features/savings/lib/month-surplus.ts +
 * features/fixed/lib/fixed-spend.ts).
 */
export async function loadMonthFigures(
  userId: string,
  window: MonthWindow,
  today: Date,
): Promise<MonthFigures> {
  const [incomes, fixedItems, payments, variablePaise] = await Promise.all([
    loadIncomeLedger(userId, window.start, window.nextStart),
    listFixed(userId),
    listPaymentsAttributedToRange(userId, window.start, window.nextStart),
    sumVariableInRange(userId, window.start, window.lastDay),
  ]);
  const fixed = fixedSpendForMonth({
    monthStart: window.start,
    nextMonthStart: window.nextStart,
    today,
    fixedItems,
    payments,
  });
  return {
    incomePaise: incomeForMonth(incomes, window.start),
    fixedPaise: fixed.totalPaise,
    variablePaise,
  };
}

/** Last month's sweepable surplus as of `today` (null if none / swept). */
export async function computePendingSweep(
  userId: string,
  today: Date,
): Promise<{ window: MonthWindow; pending: PendingSweep | null }> {
  const window = monthWindowUtc(today, -1);
  const [swept, figures] = await Promise.all([
    hasMonthSurplus(userId, window),
    loadMonthFigures(userId, window, today),
  ]);
  return { window, pending: buildPendingSweep(window, figures, swept) };
}

/** This month's projected shortfall coverable from savings, if any. */
export async function computeShortfallHint(
  userId: string,
  today: Date,
): Promise<{ window: MonthWindow; hint: ShortfallHint | null }> {
  const window = monthWindowUtc(today);
  const [covered, figures, balance] = await Promise.all([
    hasMonthCover(userId, window),
    loadMonthFigures(userId, window, today),
    getSavingsBalance(userId),
  ]);
  const projected = projectedFreeCash(
    figures,
    daysElapsedIn(window, today),
    window.daysInMonth,
  );
  return { window, hint: buildShortfallHint(projected, balance, covered) };
}
