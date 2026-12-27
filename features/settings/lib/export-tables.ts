import type { PlainBudget } from "@/db/repositories/budgets";
import type { PlainCard, PlainCardPayment } from "@/db/repositories/cards";
import type { PlainCategory } from "@/db/repositories/categories";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import type { PlainIncomeReceipt } from "@/db/repositories/income";
import type { PlainPayment } from "@/db/repositories/payments";
import type { PlainReceivable } from "@/db/repositories/receivables";
import type { PlainRecovery } from "@/db/repositories/recoveries";
import type { PlainSavingsEntry } from "@/db/repositories/savings";
import type { PlainVariable } from "@/db/repositories/variable";
import { frequencyLabel } from "@/features/fixed/lib/frequency";
import { ONE_OFF_LABELS } from "@/features/income/lib/labels";
import { TYPE_LABELS } from "@/features/receivables/lib/labels";
import { KIND_LABEL } from "@/features/savings/lib/labels";
import { csvCell } from "@/lib/api/csv";
import { toDateInputValue } from "@/lib/format/date";
import { paiseToRupeesCell } from "./export-download";
import type { ExportKind } from "./export-kinds";

/**
 * Spreadsheets for people: names instead of ids, dates as YYYY-MM-DD, amounts
 * in rupees. The JSON export keeps every id and the exact paise. Pure.
 */
export type ExportTablesInput = {
  spending: PlainVariable[];
  income: (Omit<PlainIncomeReceipt, "sourceId"> & { source: string | null })[];
  bills: PlainFixedExpense[];
  billPayments: PlainPayment[];
  savings: PlainSavingsEntry[];
  budgets: PlainBudget[];
  receivables: PlainReceivable[];
  /** Repayments within the chosen dates. */
  recoveries: PlainRecovery[];
  /** Every repayment: "Got back" is a total whatever dates are chosen. */
  allRecoveries: PlainRecovery[];
  cardPayments: PlainCardPayment[];
  categories: PlainCategory[];
  cards: PlainCard[];
  goals: { id: string; name: string }[];
  groups: { id: string; name: string }[];
};

export type ExportTable = { slug: string; csv: string; rowCount: number };

type Column<T> = [header: string, value: (row: T) => unknown, type?: "money"];

const day = (d: Date | null | undefined) => (d ? toDateInputValue(d) : null);
const yesNo = (v: boolean) => (v ? "Yes" : "No");

function table<T>(slug: string, rows: readonly T[], columns: Column<T>[]): ExportTable {
  const lines = [
    columns.map(([header]) => csvCell(header)).join(","),
    ...rows.map((row) =>
      columns
        .map(([, value, type]) => {
          const v = value(row);
          // Already a plain number: the formula guard would quote a minus sign.
          return type === "money" ? paiseToRupeesCell(v == null ? "" : String(v)) : csvCell(v);
        })
        .join(","),
    ),
  ];
  return { slug, csv: `${lines.join("\n")}\n`, rowCount: rows.length };
}

export function buildExportTables(kind: ExportKind, data: ExportTablesInput): ExportTable[] {
  const names = (list: readonly { id: string; name: string }[], deleted: string) => {
    const byId = new Map(list.map((x) => [x.id, x.name]));
    return (id: string | null | undefined) => (id ? (byId.get(id) ?? deleted) : null);
  };
  const category = names(data.categories, "Deleted category");
  const card = names(data.cards, "Deleted card");
  const group = names(data.groups, "Deleted group");

  switch (kind) {
    case "spending":
      return [
        table("spending", data.spending, [
          ["Date", (r) => day(r.date)],
          ["Category", (r) => category(r.categoryId)],
          ["Amount", (r) => r.amountPaise, "money"],
          ["Currency", (r) => r.currency],
          ["Card", (r) => card(r.cardId)],
          ["Group", (r) => group(r.groupId)],
          ["Tags", (r) => r.tags.join(", ")],
          ["Note", (r) => r.note],
        ]),
      ];
    case "income":
      return [
        table("income", data.income, [
          ["Month", (r) => r.period],
          ["Received on", (r) => day(r.receivedDate)],
          ["From", (r) => r.source ?? (r.kind ? ONE_OFF_LABELS[r.kind] : null)],
          ["Amount", (r) => r.amountPaise, "money"],
          ["Status", (r) => (r.status === "received" ? "Received" : "Skipped")],
          ["Note", (r) => r.note],
        ]),
      ];
    case "bills":
      return [
        table("bills", data.bills, [
          ["Name", (r) => r.name],
          ["Category", (r) => category(r.categoryId)],
          ["Amount", (r) => r.amountPaise, "money"],
          ["How often", (r) => frequencyLabel(r.intervalUnit, r.intervalValue)],
          ["Starts", (r) => day(r.startDate)],
          ["Ends", (r) => day(r.endDate)],
          ["Last paid", (r) => day(r.lastPaidDate)],
          ["Auto-debit", (r) => yesNo(r.isAutoDebit)],
          ["Card", (r) => card(r.cardId)],
          ["Group", (r) => group(r.groupId)],
          ["Paused", (r) => yesNo(!r.isActive)],
          ["Note", (r) => r.note],
        ]),
      ];
    case "billPayments": {
      const bill = names(data.bills, "Deleted bill");
      return [
        table("bill-payments", data.billPayments, [
          ["Paid on", (r) => day(r.paidDate)],
          ["Bill", (r) => bill(r.fixedExpenseId)],
          ["Amount", (r) => r.amountPaise, "money"],
          ["Due date", (r) => day(r.cycleStart)],
          ["Card", (r) => card(r.cardId)],
          ["Group", (r) => group(r.groupId)],
          ["Note", (r) => r.note],
        ]),
      ];
    }
    case "savings": {
      const goal = names(data.goals, "Deleted goal");
      return [
        table("savings", data.savings, [
          ["Date", (r) => day(r.effectiveDate)],
          ["Type", (r) => KIND_LABEL[r.kind]],
          ["Amount", (r) => r.amountPaise, "money"],
          ["Goal", (r) => goal(r.goalId)],
          ["Note", (r) => r.note],
        ]),
      ];
    }
    case "budgets":
      return [
        table("budgets", data.budgets, [
          ["Category", (r) => category(r.categoryId)],
          ["From month", (r) => day(r.effectiveFrom)?.slice(0, 7)],
          ["Amount", (r) => r.amountPaise, "money"],
          ["Per", (r) => (r.period === "month" ? "Month" : "Year")],
          ["Carries over", (r) => yesNo(r.rollover)],
        ]),
      ];
    case "owed": {
      const back = new Map<string, number>();
      for (const r of data.allRecoveries) {
        back.set(r.receivableId, (back.get(r.receivableId) ?? 0) + r.amountPaise);
      }
      const who = names(
        data.receivables.map((r) => ({ id: r.id, name: r.counterparty })),
        "Deleted entry",
      );
      return [
        table("owed-to-you", data.receivables, [
          ["Who", (r) => r.counterparty],
          ["Type", (r) => TYPE_LABELS[r.type]],
          ["For", (r) => r.purpose],
          ["Amount", (r) => r.principalPaise, "money"],
          ["Got back", (r) => back.get(r.id) ?? 0, "money"],
          ["Currency", (r) => r.currency],
          ["Date given", (r) => day(r.dateOut)],
          ["Expected back", (r) => day(r.expectedReturnDate)],
          ["Written off", (r) => yesNo(r.writtenOff)],
          ["Note", (r) => r.note],
        ]),
        table("money-returned", data.recoveries, [
          ["Date", (r) => day(r.recoveredDate)],
          ["Who", (r) => who(r.receivableId)],
          ["Amount", (r) => r.amountPaise, "money"],
          ["Put into savings", (r) => yesNo(r.toSavings)],
          ["Note", (r) => r.note],
        ]),
      ];
    }
    case "cardBills":
      return [
        table("card-bills", data.cardPayments, [
          ["Card", (r) => card(r.cardId)],
          ["Bill date", (r) => day(r.closesOn)],
          ["Bank's bill amount", (r) => r.billedPaise, "money"],
          ["Paid", (r) => r.amountPaise, "money"],
          ["Paid on", (r) => day(r.paidOn)],
        ]),
      ];
    case "categories":
      return [
        table("categories", data.categories, [
          ["Name", (r) => r.name],
          ["Used for", (r) => (r.type === "Fixed" ? "Bills" : "Spending")],
        ]),
      ];
  }
}
