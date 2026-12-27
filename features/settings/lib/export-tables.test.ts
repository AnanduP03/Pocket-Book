import { describe, expect, it } from "vitest";
import { EXPORT_KINDS, listLabels, periodRange, undatedKinds } from "./export-kinds";
import { buildExportTables, type ExportTablesInput } from "./export-tables";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const at = { createdAt: d("2026-12-01"), updatedAt: d("2026-12-01") };

const empty: ExportTablesInput = {
  spending: [], income: [], bills: [], billPayments: [], savings: [], budgets: [],
  receivables: [], recoveries: [], allRecoveries: [], cardPayments: [], cards: [], goals: [], groups: [],
  categories: [{ id: "c1", name: "Food, home", type: "Variable", icon: "x", color: "y", ...at }],
};
const spend = {
  id: "s1", date: d("2026-12-05"), amountPaise: 10050, currency: "INR", categoryId: "c1",
  note: "=1+1", tags: ["a", "b"], cardId: "k1", groupId: "g1", linked: false, ...at,
};

describe("buildExportTables", () => {
  it("writes names, plain dates and rupees, and neutralises formulas", () => {
    const [t] = buildExportTables("spending", {
      ...empty,
      cards: [{ id: "k1", name: "Blue", statementDay: 1, dueDays: 20, archived: true, createdAt: d("2026-01-01") }],
      groups: [{ id: "g1", name: "Kashmir trip" }],
      spending: [spend],
    });
    expect(t).toEqual({
      slug: "spending",
      rowCount: 1,
      csv: 'Date,Category,Amount,Currency,Card,Group,Tags,Note\n2026-12-05,"Food, home",100.50,INR,Blue,Kashmir trip,"a, b",\'=1+1\n',
    });
  });

  it("keeps a withdrawal a negative number and names a deleted goal", () => {
    const [t] = buildExportTables("savings", {
      ...empty,
      savings: [{ id: "v", amountPaise: -250, kind: "manual_withdrawal", effectiveDate: d("2026-12-01"), note: null, goalId: "gone", ...at }],
    });
    expect(t!.csv.split("\n")[1]).toBe("2026-12-01,Withdrawal,-2.50,Deleted goal,");
  });

  it("leaves an unpaid card bill's amount empty rather than zero", () => {
    const [t] = buildExportTables("cardBills", {
      ...empty,
      cardPayments: [{ id: "p", cardId: "k", closesOn: d("2026-12-13"), billedPaise: 5000, amountPaise: null, paidOn: null }],
    });
    expect(t!.csv.split("\n")[1]).toBe("Deleted card,2026-12-13,50.00,,");
  });

  it("totals what came back over all time, and lists only repayments in range", () => {
    const rec = { id: "r1", receivableId: "o1", amountPaise: 3000, recoveredDate: d("2026-11-01"), toSavings: false, savingsEntryId: null, note: null, ...at };
    const later = { ...rec, id: "r2", amountPaise: 2000, recoveredDate: d("2026-12-01") };
    const [owed, back] = buildExportTables("owed", {
      ...empty,
      receivables: [{ id: "o1", type: "loan", counterparty: "Sam", purpose: null, principalPaise: 9000, currency: "INR", dateOut: d("2026-10-01"), expectedReturnDate: null, writtenOff: false, countsInFreeCash: false, note: null, ...at }],
      allRecoveries: [rec, later],
      recoveries: [later],
    });
    expect(owed!.csv.split("\n")[1]).toBe("Sam,Loan,,90.00,50.00,INR,2026-10-01,,No,");
    expect(back!.csv.split("\n").slice(1)).toEqual(["2026-12-01,Sam,20.00,No,", ""]);
  });

  it("builds every kind with no rows", () => {
    for (const kind of EXPORT_KINDS) {
      for (const t of buildExportTables(kind, { ...empty, categories: [] })) expect(t.rowCount).toBe(0);
    }
  });
});

describe("periodRange", () => {
  const today = d("2027-01-15");
  it("covers whole months, across a year end", () => {
    expect(periodRange("this-month", today)).toEqual({ start: "2027-01-01", end: "2027-01-31" });
    expect(periodRange("last-month", today)).toEqual({ start: "2026-12-01", end: "2026-12-31" });
  });
  it("counts 90 days including today", () => {
    expect(periodRange("last-90", today)).toEqual({ start: "2026-10-18", end: "2027-01-15" });
  });
  it("leaves all time open", () => {
    expect(periodRange("all", today)).toEqual({ start: null, end: null });
  });
});

it("names the lists that dates don't narrow", () => {
  expect(listLabels(undatedKinds(EXPORT_KINDS))).toBe("Bills, Budgets, Owed to you and Categories");
});
