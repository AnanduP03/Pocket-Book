import { describe, expect, it } from "vitest";
import { amountTimeline, buildIncomeView, groupRows, pastPayLine, payLine, paydayRule, paydaySentence, statusLine } from "./view-model";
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
  it("shows next month's pay when it arrives this month (paid in advance)", () => {
    const s = src({ paidFor: "next", amounts: [{ fromPeriod: "2027-01", amountPaise: 100 }] });
    const v = buildIncomeView(ledger({ sources: [s] }), utc(2026, 12, 22));
    expect(v.rows.map((r) => r.period)).toEqual(["2027-01"]);
    expect(v.rows[0]!.status).toMatchObject({ kind: "upcoming", date: utc(2026, 12, 31) });
    // Not this month's pay, so not paired with this month's pending total.
    expect(v.nextPayday).toBeNull();
    // It counts for January, not December.
    expect(v.month.totalPaise).toBe(0);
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
    expect(paydayRule(src({ paidFor: "next" }))).toBe("Last working day of the month before");
    expect(paydayRule(src({ paydayKind: "working_day", paydayDay: 3 }))).toBe("3rd working day of the month");
    expect(paydayRule(src({ paydayKind: "day", paydayDay: 1, weekendShift: "after" }))).toBe(
      "On the 1st of the month, or the working day after",
    );
  });
  it("describes a status", () => {
    expect(statusLine({ kind: "late", date: utc(2026, 12, 1), amountPaise: 1, daysLate: 1 }, "en-IN", "2026-12", "2026-12")).toBe("1 day late");
    expect(statusLine({ kind: "skipped" }, "en-IN", "2026-11", "2026-12")).toBe("Not coming (for November)");
  });
});

describe("plain-language lines", () => {
  it("always names the month the pay is for", () => {
    expect(payLine({ kind: "upcoming", date: utc(2026, 12, 31), amountPaise: 1 }, "2027-01", "en-IN")).toBe(
      "January’s pay · arrives Thu, 31 Dec",
    );
    expect(payLine({ kind: "late", date: utc(2026, 12, 3), amountPaise: 1, daysLate: 19 }, "2026-11", "en-IN")).toBe(
      "November’s pay · 19 days late",
    );
    expect(payLine({ kind: "skipped" }, "2026-12", "en-IN")).toBe("December’s pay · not coming");
  });
  it("measures early and late against the payday, not the month", () => {
    const got = (d: Date) => ({ kind: "received" as const, amountPaise: 1, date: d });
    // November's pay in advance, due 30 Oct: on time, even though it's October.
    expect(pastPayLine(got(utc(2026, 10, 30)), "2026-11", "en-IN", utc(2026, 10, 30))).toBe("Arrived Fri, 30 Oct");
    expect(pastPayLine(got(utc(2026, 10, 28)), "2026-11", "en-IN", utc(2026, 10, 30))).toBe("Arrived early, Wed, 28 Oct");
    expect(pastPayLine(got(utc(2026, 12, 4)), "2026-11", "en-IN", utc(2026, 12, 3))).toBe("Arrived 1 day late, Fri, 4 Dec");
    expect(pastPayLine(got(utc(2026, 11, 10)), "2026-11", "en-IN")).toBe("Arrived Tue, 10 Nov");
    expect(pastPayLine({ kind: "late", date: utc(2026, 11, 3), amountPaise: 1, daysLate: 2 }, "2026-11", "en-IN")).toBe(
      "Not marked received",
    );
  });
  it("groups rows into waiting, coming up and received", () => {
    const s = src({ paidFor: "previous", paydayKind: "day", paydayDay: 3 });
    const v = buildIncomeView(ledger({ sources: [s, src({ id: "s2" })] }), utc(2026, 12, 22));
    const g = groupRows(v.rows);
    expect(g.waiting.map((r) => r.period)).toEqual(["2026-11"]);
    expect(g.coming.map((r) => `${r.source.id}:${r.period}`)).toEqual(["s2:2026-12", "s1:2026-12"]);
    expect(g.received).toHaveLength(0);
  });
});

describe("source sheet text", () => {
  it("says when pay arrives relative to the month it's for", () => {
    expect(paydaySentence(src({ paidFor: "next" }))).toBe(
      "Arrives on the last working day of the month before the one it’s for.",
    );
    expect(paydaySentence(src({ paydayKind: "working_day", paydayDay: 3, paidFor: "previous" }))).toBe(
      "Arrives on the 3rd working day of the month after the one it’s for.",
    );
    expect(paydaySentence(src({ paydayKind: "day", paydayDay: 1, weekendShift: "after" }))).toBe(
      "Arrives on the 1st of the month it’s for (the Monday after, if that’s a weekend).",
    );
  });
  it("turns amount steps into spans, newest first", () => {
    const steps = [
      { fromPeriod: "2026-04", amountPaise: 3 },
      { fromPeriod: "2024-06", amountPaise: 1 },
      { fromPeriod: "2025-04", amountPaise: 2 },
    ];
    expect(amountTimeline(steps, null)).toEqual([
      { amountPaise: 3, from: "2026-04", to: null },
      { amountPaise: 2, from: "2025-04", to: "2026-03" },
      { amountPaise: 1, from: "2024-06", to: "2025-03" },
    ]);
    expect(amountTimeline(steps, "2026-08")[0]!.to).toBe("2026-08");
  });
});
