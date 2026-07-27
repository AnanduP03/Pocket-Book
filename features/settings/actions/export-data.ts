"use server";

import {
  listIncomeEntries,
  type PlainIncomeEntry,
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
import { requireUser } from "@/lib/auth/server";
import { fromDateInputValue } from "@/lib/format/date";

type Ok<T> = { ok: true; data: T };
type Fail = { ok: false; error: { code: string; message: string } };
type ActionResult<T> = Ok<T> | Fail;

function fromUnknown(err: unknown): Fail {
  const message = err instanceof Error ? err.message : "Export failed";
  return { ok: false, error: { code: "EXPORT_FAILED", message } };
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
  schema: "1.0";
  range: { start: string | null; end: string | null } | null;
  income: PlainIncomeEntry[];
  fixed: PlainFixedExpense[];
  variable: PlainVariable[];
  payments: PlainPayment[];
  savings: PlainSavingsEntry[];
  categories: PlainCategory[];
  settings: Awaited<ReturnType<typeof getSettings>>;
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
  const [income, fixed, variable, payments, savings, categories, settings] =
    await Promise.all([
      listIncomeEntries(userId),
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
    ]);
  return {
    exportedAt: new Date().toISOString(),
    schema: "1.0",
    range: hasRange
      ? { start: range?.start ?? null, end: range?.end ?? null }
      : null,
    income: hasRange
      ? income.filter((e) => inRange(e.effectiveDate, start, end))
      : income,
    fixed,
    variable,
    payments: hasRange
      ? payments.filter((p) => inRange(p.paidDate, start, end))
      : payments,
    savings: hasRange
      ? savings.filter((s) => inRange(s.effectiveDate, start, end))
      : savings,
    categories,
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

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  const s = String(value);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function rowsToCsv(rows: Record<string, unknown>[], columns: string[]): string {
  const header = columns.map(csvCell).join(",");
  const body = rows
    .map((r) => columns.map((c) => csvCell(r[c])).join(","))
    .join("\n");
  return rows.length === 0 ? header + "\n" : header + "\n" + body + "\n";
}

const COLUMNS: Record<ExportDomain, string[]> = {
  income: [
    "id",
    "amountPaise",
    "effectiveDate",
    "note",
    "createdAt",
    "updatedAt",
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
    "createdAt",
    "updatedAt",
  ],
  payments: [
    "id",
    "fixedExpenseId",
    "paidDate",
    "amountPaise",
    "note",
    "usedThisCycle",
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
