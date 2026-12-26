"use server";

import {
  listIncomeReceipts,
  listIncomeSources,
  listLegacyIncomeEntries,
  type PlainIncomeEntry,
  type PlainIncomeSource,
} from "@/db/repositories/income";
import { listFixed, type PlainFixedExpense } from "@/db/repositories/fixed";
import { listVariable, type PlainVariable } from "@/db/repositories/variable";
import { listAllPayments, type PlainPayment } from "@/db/repositories/payments";
import { listSavings, type PlainSavingsEntry } from "@/db/repositories/savings";
import {
  listCategories,
  type PlainCategory,
} from "@/db/repositories/categories";
import { getSettings } from "@/db/repositories/settings";
import { listCardPayments, listCards, type PlainCard, type PlainCardPayment } from "@/db/repositories/cards";
import { listBudgets, type PlainBudget } from "@/db/repositories/budgets";
import { listReceivables, type PlainReceivable } from "@/db/repositories/receivables";
import { listAllRecoveries, type PlainRecovery } from "@/db/repositories/recoveries";
import { requireUser } from "@/lib/auth/server";
import { fromDateInputValue } from "@/lib/format/date";
import { rowsToCsv } from "@/lib/api/csv";
import { fail, type ActionResult } from "@/lib/action-result";

/** Never echo raw driver/Mongo messages to the client; log them instead. */
function fromUnknown(err: unknown) {
  console.error("[export] failed", err);
  return fail("EXPORT_FAILED", "Export failed. Please try again.");
}

export type ExportDomain =
  | "income"
  | "fixed"
  | "variable"
  | "payments"
  | "savings"
  | "categories";

/** ISO date strings (YYYY-MM-DD); a null bound means open-ended on that side. */
export type ExportRange = { start: string | null; end: string | null };

type AllUserData = {
  exportedAt: string;
  schema: "1.2";
  range: { start: string | null; end: string | null } | null;
  /** Money that came in: regular payments recorded as received or
   *  skipped, and one-offs. */
  income: IncomeExportRow[];
  incomeSources: PlainIncomeSource[];
  /** The pre-2027 single-figure entries, kept as they were. */
  incomeLegacy: PlainIncomeEntry[];
  fixed: PlainFixedExpense[];
  variable: PlainVariable[];
  payments: PlainPayment[];
  savings: PlainSavingsEntry[];
  categories: PlainCategory[];
  /** Credit cards (names and statement days only) and statement-paid marks. */
  cards: PlainCard[];
  cardPayments: PlainCardPayment[];
  budgets: PlainBudget[];
  /** Owed to you, and the money that came back. */
  receivables: PlainReceivable[];
  recoveries: PlainRecovery[];
  settings: Awaited<ReturnType<typeof getSettings>>;
};

type IncomeExportRow = {
  id: string;
  source: string | null;
  kind: string | null;
  period: string;
  status: "received" | "skipped";
  amountPaise: number;
  receivedDate: Date | null;
  note: string | null;
  createdAt: Date;
};

/** Whether `d` falls within [start, end]; a null bound is treated as open. */
function inRange(d: Date, start: Date | null, end: Date | null): boolean {
  if (start && d < start) return false;
  if (end && d > end) return false;
  return true;
}

async function gather(
  userId: string,
  range?: ExportRange,
): Promise<AllUserData> {
  const start = range?.start ? fromDateInputValue(range.start) : null;
  const end = range?.end ? fromDateInputValue(range.end) : null;
  const hasRange = Boolean(start || end);

  const wideStart = new Date(Date.UTC(2000, 0, 1));
  const wideEnd = new Date(Date.UTC(2200, 0, 1));
  const [sources, receipts, legacy, fixed, variable, payments, savings, categories, settings, cards, cardPayments, budgets, receivables, recoveries] =
    await Promise.all([
      listIncomeSources(userId),
      listIncomeReceipts(userId, "2000-01", "2200-12"),
      listLegacyIncomeEntries(userId),
      listFixed(userId),
      listVariable(userId, {
        start: start ?? wideStart,
        end: end ?? wideEnd,
        limit: 100_000,
      }),
      listAllPayments(userId),
      listSavings(userId),
      listCategories(userId),
      getSettings(userId),
      listCards(userId, { includeArchived: true }),
      listCardPayments(userId, wideStart),
      listBudgets(userId),
      listReceivables(userId),
      listAllRecoveries(userId),
    ]);
  const sourceName = new Map(sources.map((s) => [s.id, s.name] as const));
  const income: IncomeExportRow[] = receipts.map((r) => ({
    id: r.id,
    source: r.sourceId ? (sourceName.get(r.sourceId) ?? null) : null,
    kind: r.kind,
    period: r.period,
    status: r.status,
    amountPaise: r.amountPaise,
    receivedDate: r.receivedDate,
    note: r.note,
    createdAt: r.createdAt,
  }));
  // A month-level row is in range when its month overlaps the range.
  const periodInRange = (p: string) =>
    (!start || p >= start.toISOString().slice(0, 7)) && (!end || p <= end.toISOString().slice(0, 7));
  return {
    exportedAt: new Date().toISOString(),
    schema: "1.2",
    range: hasRange
      ? { start: range?.start ?? null, end: range?.end ?? null }
      : null,
    income: hasRange ? income.filter((e) => periodInRange(e.period)) : income,
    incomeSources: sources,
    incomeLegacy: hasRange
      ? legacy.filter((e) => inRange(e.effectiveDate, start, end))
      : legacy,
    fixed,
    variable,
    payments: hasRange
      ? payments.filter((p) => inRange(p.paidDate, start, end))
      : payments,
    savings: hasRange
      ? savings.filter((s) => inRange(s.effectiveDate, start, end))
      : savings,
    categories,
    cards,
    cardPayments: hasRange ? cardPayments.filter((p) => inRange(p.closesOn, start, end)) : cardPayments,
    budgets,
    receivables,
    recoveries: hasRange
      ? recoveries.filter((r) => inRange(r.recoveredDate, start, end))
      : recoveries,
    settings,
  };
}

export async function exportAllJsonAction(
  range?: ExportRange,
  domains?: ExportDomain[],
): Promise<ActionResult<{ filename: string; json: string }>> {
  const user = await requireUser();
  try {
    const data = await gather(user.id, range);
    let payload: Record<string, unknown> = data;
    // When specific domains are requested, keep only those (plus metadata) so
    // the archive contains exactly what the user selected.
    if (domains && domains.length > 0) {
      const picked: Record<string, unknown> = {
        exportedAt: data.exportedAt,
        schema: data.schema,
        range: data.range,
      };
      for (const d of domains) picked[d] = data[d];
      // Expenses, bills and payments name cards by id: bring the cards along.
      if (domains.some((d) => d === "variable" || d === "fixed" || d === "payments")) {
        picked.cards = data.cards;
        picked.cardPayments = data.cardPayments;
      }
      if (domains.includes("income")) {
        picked.incomeSources = data.incomeSources;
        picked.incomeLegacy = data.incomeLegacy;
      }
      payload = picked;
    }
    const filename = `pocketbook-export-${rangeSuffix(range)}.json`;
    return {
      ok: true,
      data: { filename, json: JSON.stringify(payload, null, 2) },
    };
  } catch (err) {
    return fromUnknown(err);
  }
}

/** Filename suffix: the range when filtered, otherwise today's date. */
function rangeSuffix(range?: ExportRange): string {
  if (range?.start || range?.end) {
    const start = range.start ?? "start";
    const end = range.end ?? "end";
    return `${start}_${end}`;
  }
  return new Date().toISOString().slice(0, 10);
}

const COLUMNS: Record<ExportDomain, string[]> = {
  income: [
    "id",
    "source",
    "kind",
    "period",
    "status",
    "amountPaise",
    "receivedDate",
    "note",
    "createdAt",
  ],
  fixed: [
    "id",
    "name",
    "amountPaise",
    "categoryId",
    "isActive",
    "isAutoDebit",
    "startDate",
    "intervalValue",
    "intervalUnit",
    "endDate",
    "lastPaidDate",
    "note",
    "cardId",
    "createdAt",
    "updatedAt",
  ],
  variable: [
    "id",
    "amountPaise",
    "currency",
    "categoryId",
    "date",
    "note",
    "tags",
    "cardId",
    "createdAt",
    "updatedAt",
  ],
  payments: [
    "id",
    "fixedExpenseId",
    "paidDate",
    "cycleStart",
    "amountPaise",
    "note",
    "usedThisCycle",
    "cardId",
    "createdAt",
    "updatedAt",
  ],
  savings: [
    "id",
    "amountPaise",
    "effectiveDate",
    "kind",
    "goalId",
    "note",
    "createdAt",
    "updatedAt",
  ],
  categories: ["id", "name", "type", "icon", "color", "createdAt", "updatedAt"],
};

export async function exportDomainCsvAction(
  domain: ExportDomain,
  range?: ExportRange,
): Promise<ActionResult<{ filename: string; csv: string; rowCount: number }>> {
  const user = await requireUser();
  try {
    const data = await gather(user.id, range);
    const rows = data[domain] as unknown as Record<string, unknown>[];
    const csv = rowsToCsv(rows, COLUMNS[domain]);
    const filename = `pocketbook-${domain}-${rangeSuffix(range)}.csv`;
    return { ok: true, data: { filename, csv, rowCount: rows.length } };
  } catch (err) {
    return fromUnknown(err);
  }
}
