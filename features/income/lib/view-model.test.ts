import { describe, expect, it } from "vitest";
import { buildIncomeView, paydayRule, statusLine } from "./view-model";
import type { IncomeLedger, LedgerSource } from "./ledger";

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const src = (over: Partial<LedgerSource> = {}): LedgerSource => ({
  id: "s1",
  name: "Salary",
  amounts: [{ fromPeriod: "2026-10", amountPaise: 100 }],
  paydayKind: "last_working_day",
  paydayDay: null,
  paidFor: "same",
  endPeriod: null,
  ...over,
});
const ledger = (over: Partial<IncomeLedger> = {}): IncomeLedger => ({
  sources: [src()],
  receipts: [],
  currentPeriod: "2026-12",
  countExpected: true,
  ...over,
});

describe("buildIncomeView", () => {
  it("lists this month's pay and the next payday", () => {
    const v = buildIncomeView(ledger(), utc(2026, 12, 22));
    expect(v.rows).toHaveLength(1);
    expect(v.rows[0]!.status.kind).toBe("upcoming");
    expect(v.nextPayday?.date).toEqual(utc(2026, 12, 31));
    expect(v.month.totalPaise).toBe(100);
  });
  it("keeps last month's unrecorded pay in arrears at the top", () => {
    const s = src({ paidFor: "previous", paydayKind: "day", paydayDay: 5 });
    const v = buildIncomeView(ledger({ sources: [s] }), utc(2026, 12, 3));
    expect(v.rows.map((r) => r.period)).toEqual(["2026-11", "2026-12"]);
    expect(v.rows[0]!.status.kind).toBe("upcoming");
  });
  it("groups earlier months with activity, newest first", () => {
    const v = buildIncomeView(
      ledger({
        receipts: [
          { id: "g", sourceId: null, kind: "gift", period: "2026-08", status: "received", amountPaise: 5, receivedDate: utc(2026, 8, 3) },
        ],
      }),
      utc(2026, 12, 22),
    );
    expect(v.earlier.map((g) => g.period)).toEqual(["2026-11", "2026-10", "2026-08"]);
    expect(v.earlier[2]!.income.totalPaise).toBe(5);
  });
  it("separates stopped sources", () => {
    const v = buildIncomeView(ledger({ sources: [src({ endPeriod: "2026-11" })] }), utc(2026, 12, 22));
    expect(v.rows).toHaveLength(0);
    expect(v.stopped).toHaveLength(1);
  });
});

describe("labels", () => {
  it("describes the payday", () => {
    expect(paydayRule(src())).toBe("Last working day of the month");
    expect(paydayRule(src({ paydayKind: "day", paydayDay: 22 }))).toBe("On the 22nd of the month");
    expect(paydayRule(src({ paydayKind: "day", paydayDay: 11, paidFor: "previous" }))).toBe(
      "On the 11th of the next month",
    );
  });
  it("describes a status", () => {
    expect(statusLine({ kind: "late", date: utc(2026, 12, 1), amountPaise: 1, daysLate: 1 }, "en-IN", "2026-12", "2026-12")).toBe("1 day late");
    expect(statusLine({ kind: "skipped" }, "en-IN", "2026-11", "2026-12")).toBe("Not coming (for November)");
  });
});
