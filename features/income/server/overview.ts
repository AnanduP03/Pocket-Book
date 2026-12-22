import "server-only";
import { listIncomeReceipts, listIncomeSources, type PlainIncomeReceipt, type PlainIncomeSource } from "@/db/repositories/income";
import { getSettings } from "@/db/repositories/settings";
import { todayInTimeZone } from "@/lib/format/date";
import { periodOf, shiftPeriod, type Period } from "../lib/ledger";

/** Months of history the Income screen loads. */
const HISTORY_MONTHS = 12;

export type IncomeOverview = {
  sources: PlainIncomeSource[];
  /** Receipts from HISTORY_MONTHS back to next month (pay in arrears). */
  receipts: PlainIncomeReceipt[];
  currentPeriod: Period;
  /** The user's today, ISO (UTC midnight). */
  today: string;
  countExpected: boolean;
};

export async function loadIncomeOverview(userId: string): Promise<IncomeOverview> {
  const settings = await getSettings(userId);
  const today = todayInTimeZone(settings.timeZone);
  const current = periodOf(today);
  const sources = await listIncomeSources(userId);
  const receipts = await listIncomeReceipts(userId, shiftPeriod(current, -HISTORY_MONTHS), shiftPeriod(current, 1));
  return {
    sources,
    receipts,
    currentPeriod: current,
    today: today.toISOString(),
    countExpected: settings.countExpectedIncome,
  };
}
