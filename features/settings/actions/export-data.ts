"use server";

import {
  listIncomeReceipts,
  listIncomeSources,
  listLegacyIncomeEntries,
  type PlainIncomeEntry,
  type PlainIncomeReceipt,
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
import { listGroups, type PlainGroup } from "@/db/repositories/groups";
import { listBudgets, type PlainBudget } from "@/db/repositories/budgets";
import { listReceivables, type PlainReceivable } from "@/db/repositories/receivables";
import { listAllRecoveries, type PlainRecovery } from "@/db/repositories/recoveries";
import { requireUser } from "@/lib/auth/server";
import { fromDateInputValue, toDateInputValue, todayInTimeZone } from "@/lib/format/date";
import { fail, type ActionResult } from "@/lib/action-result";
import { z } from "zod";
import type { ExportFile } from "../lib/export-download";
import { EXPORT_KINDS, type ExportKind, type ExportRange } from "../lib/export-kinds";
import { buildExportTables } from "../lib/export-tables";

/** Never echo raw driver/Mongo messages to the client; log them instead. */
function fromUnknown(err: unknown) {
  console.error("[export] failed", err);
  return fail("EXPORT_FAILED", "Export failed. Please try again.");
}

type AllUserData = {
  exportedAt: string;
  schema: "1.3";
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
  /** Trips and other groups expenses and bills can be in. */
  groups: PlainGroup[];
  budgets: PlainBudget[];
  /** Owed to you, and the money that came back. */
  receivables: PlainReceivable[];
  recoveries: PlainRecovery[];
  settings: Awaited<ReturnType<typeof getSettings>>;
};

type IncomeExportRow = {
  id: string;
  source: string | null;
  kind: PlainIncomeReceipt["kind"];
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
): Promise<{ data: AllUserData; allRecoveries: PlainRecovery[] }> {
  const start = range?.start ? fromDateInputValue(range.start) : null;
  const end = range?.end ? fromDateInputValue(range.end) : null;
  const hasRange = Boolean(start || end);

  const wideStart = new Date(Date.UTC(2000, 0, 1));
  const wideEnd = new Date(Date.UTC(2200, 0, 1));
  const [sources, receipts, legacy, fixed, variable, payments, savings, categories, settings, cards, cardPayments, budgets, receivables, recoveries, groups] =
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
      listGroups(userId),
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
  const data: AllUserData = {
    exportedAt: new Date().toISOString(),
    schema: "1.3",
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
    groups,
    budgets,
    receivables,
    recoveries: hasRange
      ? recoveries.filter((r) => inRange(r.recoveredDate, start, end))
      : recoveries,
    settings,
  };
  return { data, allRecoveries: recoveries };
}

const isoDay = z.string().refine((v) => fromDateInputValue(v) !== null).nullable();
const inputSchema = z.object({
  kinds: z.array(z.enum(EXPORT_KINDS)).min(1),
  range: z.object({ start: isoDay, end: isoDay }),
  format: z.enum(["csv", "json"]),
});

export type ExportResult = {
  files: ExportFile[];
  /** Picked, but with nothing in it for these dates. */
  empty: ExportKind[];
};

/** What each kind is called in the JSON file, with the lists its ids point to. */
const JSON_KEYS: Record<ExportKind, (keyof AllUserData)[]> = {
  spending: ["variable", "categories", "cards", "groups"],
  income: ["income", "incomeSources", "incomeLegacy"],
  bills: ["fixed", "categories", "cards", "groups"],
  billPayments: ["payments", "fixed", "cards", "groups"],
  savings: ["savings"],
  budgets: ["budgets", "categories"],
  owed: ["receivables", "recoveries"],
  cardBills: ["cardPayments", "cards"],
  categories: ["categories"],
};

function jsonFile(payload: object, suffix: string): ExportFile {
  return {
    filename: `pocketbook-export-${suffix}.json`,
    text: JSON.stringify(payload, null, 2),
    mime: "application/json",
  };
}

/** Everything stored for the user, in one JSON file. */
export async function exportEverythingAction(): Promise<ActionResult<ExportResult>> {
  const user = await requireUser();
  try {
    const { data } = await gather(user.id);
    return { ok: true, data: { files: [jsonFile(data, fileSuffix(data))], empty: [] } };
  } catch (err) {
    return fromUnknown(err);
  }
}

/** The picked kinds of data, all in one read: every file or none. */
export async function exportSelectedAction(input: {
  kinds: ExportKind[];
  range: ExportRange;
  format: "csv" | "json";
}): Promise<ActionResult<ExportResult>> {
  const user = await requireUser();
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return fail("INVALID_INPUT", "Pick what to export and try again.");
  const { kinds, range, format } = parsed.data;
  try {
    const { data, allRecoveries } = await gather(user.id, range);
    const suffix = fileSuffix(data);
    const built = kinds.map((kind) => ({
      kind,
      tables: buildExportTables(kind, {
        spending: data.variable,
        income: data.income,
        bills: data.fixed,
        billPayments: data.payments,
        savings: data.savings,
        budgets: data.budgets,
        receivables: data.receivables,
        recoveries: data.recoveries,
        allRecoveries,
        cardPayments: data.cardPayments,
        categories: data.categories,
        cards: data.cards,
        groups: data.groups,
        goals: data.settings.savingsGoals,
      }).filter((t) => t.rowCount > 0),
    }));
    const empty = built.filter((b) => b.tables.length === 0).map((b) => b.kind);
    if (empty.length === kinds.length) return { ok: true, data: { files: [], empty } };

    if (format === "json") {
      const keys = new Set<keyof AllUserData>(["exportedAt", "schema", "range"]);
      for (const kind of kinds) for (const key of JSON_KEYS[kind]) keys.add(key);
      const picked: Record<string, unknown> = Object.fromEntries([...keys].map((key) => [key, data[key]]));
      if (kinds.includes("savings")) picked.savingsGoals = data.settings.savingsGoals;
      return { ok: true, data: { files: [jsonFile(picked, suffix)], empty } };
    }
    const files = built.flatMap((b) =>
      b.tables.map((t) => ({
        filename: `pocketbook-${t.slug}-${suffix}.csv`,
        // The byte order mark makes Excel read names and notes as UTF-8.
        text: `\ufeff${t.csv}`,
        mime: "text/csv",
      })),
    );
    return { ok: true, data: { files, empty } };
  } catch (err) {
    return fromUnknown(err);
  }
}

/** Filename suffix: the range when filtered, otherwise the user's day. */
function fileSuffix({ range, settings }: AllUserData): string {
  if (range) return `${range.start ?? "start"}_${range.end ?? "end"}`;
  return toDateInputValue(todayInTimeZone(settings.timeZone));
}
