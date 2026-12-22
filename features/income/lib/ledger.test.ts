import { describe, expect, it } from "vitest";
import { incomeAsOf } from "@/features/savings/lib/month-surplus";
import {
  averageReceived,
  expectedAmount,
  lastWorkingDay,
  legacyEntriesToSteps,
  monthIncome,
  nthWorkingDay,
  paydayFor,
  periodOf,
  periodStart,
  shiftPeriod,
  sourceStatus,
  type IncomeLedger,
  type LedgerReceipt,
  type LedgerSource,
} from "./ledger";

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));

const salary = (over: Partial<LedgerSource> = {}): LedgerSource => ({
  id: "s1",
  name: "Salary",
  amounts: [
    { fromPeriod: "2026-06", amountPaise: 50_000_00 },
    { fromPeriod: "2026-07", amountPaise: 51_323_00 },
  ],
  paydayKind: "last_working_day",
  paydayDay: null,
  paidFor: "same",
  endPeriod: null,
  ...over,
});

const ledger = (over: Partial<IncomeLedger> = {}): IncomeLedger => ({
  sources: [salary()],
  receipts: [],
  currentPeriod: "2026-12",
  countExpected: true,
  ...over,
});

const receipt = (over: Partial<LedgerReceipt>): LedgerReceipt => ({
  id: "r",
  sourceId: "s1",
  kind: null,
  period: "2026-12",
  status: "received",
  amountPaise: 0,
  receivedDate: null,
  ...over,
});

describe("periods", () => {
  it("shifts across years", () => {
    expect(shiftPeriod("2026-12", 1)).toBe("2027-01");
    expect(shiftPeriod("2026-01", -1)).toBe("2025-12");
    expect(shiftPeriod("2026-05", -17)).toBe("2024-12");
  });
  it("round-trips a month start", () => {
    expect(periodOf(periodStart("2026-02"))).toBe("2026-02");
  });
});

describe("expectedAmount", () => {
  it("is a step function over months", () => {
    const s = salary();
    expect(expectedAmount(s, "2026-05")).toBe(0);
    expect(expectedAmount(s, "2026-06")).toBe(50_000_00);
    expect(expectedAmount(s, "2026-07")).toBe(51_323_00);
    expect(expectedAmount(s, "2027-03")).toBe(51_323_00);
  });
  it("stops after the end month", () => {
    const s = salary({ endPeriod: "2026-09" });
    expect(expectedAmount(s, "2026-09")).toBe(51_323_00);
    expect(expectedAmount(s, "2026-10")).toBe(0);
  });
});

describe("paydays", () => {
  it("moves a weekend month-end back to Friday", () => {
    // 31 Jan 2027 is a Sunday, 31 Oct 2026 a Saturday, 31 Dec 2026 a Thursday.
    expect(lastWorkingDay("2027-01")).toEqual(utc(2027, 1, 29));
    expect(lastWorkingDay("2026-10")).toEqual(utc(2026, 10, 30));
    expect(lastWorkingDay("2026-12")).toEqual(utc(2026, 12, 31));
  });
  it("clamps a day past the month's end", () => {
    const s = { paydayKind: "day" as const, paydayDay: 31, paidFor: "same" as const };
    expect(paydayFor(s, "2026-02")).toEqual(utc(2026, 2, 28));
    expect(paydayFor(s, "2028-02")).toEqual(utc(2028, 2, 29));
  });
  it("puts pay in arrears in the next month", () => {
    const s = { paydayKind: "day" as const, paydayDay: 5, paidFor: "previous" as const };
    expect(paydayFor(s, "2026-12")).toEqual(utc(2027, 1, 5));
  });
});

describe("monthIncome", () => {
  it("counts expected pay before it arrives by default", () => {
    expect(monthIncome(ledger(), "2026-12").totalPaise).toBe(51_323_00);
  });
  it("can count pay only once it arrives, for this month on", () => {
    const l = ledger({ countExpected: false });
    expect(monthIncome(l, "2026-12").totalPaise).toBe(0);
    expect(monthIncome(l, "2026-12").pendingPaise).toBe(51_323_00);
    // Earlier months keep the figure they were planned on.
    expect(monthIncome(l, "2026-11").totalPaise).toBe(51_323_00);
  });
  it("uses what actually arrived", () => {
    const l = ledger({ receipts: [receipt({ amountPaise: 49_000_00 })] });
    const m = monthIncome(l, "2026-12");
    expect(m.totalPaise).toBe(49_000_00);
    expect(m.receivedPaise).toBe(49_000_00);
    expect(m.pendingPaise).toBe(0);
  });
  it("counts a skipped month as nothing", () => {
    const l = ledger({ receipts: [receipt({ status: "skipped" })] });
    expect(monthIncome(l, "2026-12").totalPaise).toBe(0);
  });
  it("adds one-offs to the month they count toward", () => {
    const l = ledger({
      receipts: [
        receipt({ id: "b", sourceId: null, kind: "bonus", amountPaise: 20_000_00 }),
        receipt({ id: "x", sourceId: null, kind: "gift", period: "2026-11", amountPaise: 1_000_00 }),
      ],
    });
    const m = monthIncome(l, "2026-12");
    expect(m.oneOffPaise).toBe(20_000_00);
    expect(m.totalPaise).toBe(71_323_00);
  });
  it("adds up several sources", () => {
    const rent = salary({ id: "s2", amounts: [{ fromPeriod: "2026-01", amountPaise: 12_000_00 }] });
    expect(monthIncome(ledger({ sources: [salary(), rent] }), "2026-12").totalPaise).toBe(63_323_00);
  });
});

describe("sourceStatus", () => {
  const s = salary();
  it("is upcoming, due, then late", () => {
    expect(sourceStatus(s, [], "2026-12", utc(2026, 12, 22)).kind).toBe("upcoming");
    expect(sourceStatus(s, [], "2026-12", utc(2026, 12, 31)).kind).toBe("due_today");
    const late = sourceStatus(s, [], "2026-12", utc(2027, 1, 2));
    expect(late).toMatchObject({ kind: "late", daysLate: 2 });
  });
  it("reports received and skipped", () => {
    expect(sourceStatus(s, [receipt({ amountPaise: 1 })], "2026-12", utc(2026, 12, 1)).kind).toBe("received");
    expect(sourceStatus(s, [receipt({ status: "skipped" })], "2026-12", utc(2026, 12, 1)).kind).toBe("skipped");
  });
  it("is inactive before it starts", () => {
    expect(sourceStatus(s, [], "2026-01", utc(2026, 1, 1)).kind).toBe("inactive");
  });
});

describe("averageReceived", () => {
  it("averages recent received months and needs two", () => {
    const s = salary();
    expect(averageReceived(s, [receipt({ period: "2026-11", amountPaise: 100 })], "2026-12")).toBeNull();
    const rs = [
      receipt({ id: "a", period: "2026-11", amountPaise: 100 }),
      receipt({ id: "b", period: "2026-10", amountPaise: 300 }),
      receipt({ id: "c", period: "2026-09", status: "skipped" }),
    ];
    expect(averageReceived(s, rs, "2026-12")).toBe(200);
  });
});

describe("legacy migration", () => {
  // Every month must resolve to the same figure as the old model.
  function check(entries: { amountPaise: number; effectiveDate: Date; createdAt?: Date }[]) {
    const steps = legacyEntriesToSteps(entries);
    const l: IncomeLedger = {
      sources: steps.length ? [salary({ amounts: steps, paydayKind: "day", paydayDay: 1 })] : [],
      receipts: [],
      currentPeriod: "2030-01",
      countExpected: true,
    };
    for (let p = "2023-01"; p <= "2029-12"; p = shiftPeriod(p, 1)) {
      const old = incomeAsOf(entries, periodStart(shiftPeriod(p, 1)));
      expect(monthIncome(l, p).totalPaise, p).toBe(old);
    }
  }

  it("matches the old figures for a typical history", () => {
    check([
      { amountPaise: 40_000_00, effectiveDate: utc(2024, 1, 1) },
      { amountPaise: 50_000_00, effectiveDate: utc(2025, 4, 1) },
      { amountPaise: 65_000_00, effectiveDate: utc(2026, 4, 1) },
    ]);
  });

  it("matches with mid-month dates and same-month corrections", () => {
    check([
      { amountPaise: 1_000, effectiveDate: utc(2024, 3, 22) },
      { amountPaise: 2_000, effectiveDate: utc(2024, 3, 5) },
      { amountPaise: 3_000, effectiveDate: utc(2024, 3, 22), createdAt: utc(2024, 4, 1) },
      { amountPaise: 4_000, effectiveDate: utc(2025, 12, 31) },
      { amountPaise: 5_000, effectiveDate: utc(2026, 1, 1) },
    ]);
  });

  it("matches random histories", () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    for (let n = 0; n < 50; n++) {
      const entries = Array.from({ length: 1 + Math.floor(rnd() * 8) }, () => ({
        amountPaise: 1 + Math.floor(rnd() * 1e7),
        effectiveDate: utc(2023 + Math.floor(rnd() * 6), 1 + Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28)),
        createdAt: utc(2030, 1, 1 + Math.floor(rnd() * 28)),
      }));
      check(entries);
    }
  });

  it("creates nothing from no entries", () => {
    expect(legacyEntriesToSteps([])).toEqual([]);
  });
});

describe("payday rules", () => {
  it("finds the Nth working day, capped at the month's last", () => {
    expect(nthWorkingDay("2026-12", 1)).toEqual(utc(2026, 12, 1)); // Tue
    expect(nthWorkingDay("2026-12", 5)).toEqual(utc(2026, 12, 7)); // skips Sat 5 / Sun 6
    expect(nthWorkingDay("2026-11", 1)).toEqual(utc(2026, 11, 2)); // 1 Nov is a Sunday
    expect(nthWorkingDay("2026-02", 23)).toEqual(utc(2026, 2, 27)); // only 20 that month
  });
  it("moves a set date off the weekend when asked", () => {
    const rule = { paydayKind: "day" as const, paydayDay: 5, paidFor: "same" as const };
    expect(paydayFor({ ...rule, weekendShift: "none" }, "2026-12")).toEqual(utc(2026, 12, 5));
    expect(paydayFor({ ...rule, weekendShift: "before" }, "2026-12")).toEqual(utc(2026, 12, 4));
    expect(paydayFor({ ...rule, weekendShift: "after" }, "2026-12")).toEqual(utc(2026, 12, 7));
    expect(paydayFor(rule, "2026-12")).toEqual(utc(2026, 12, 5));
  });
  it("pays a month in advance: January's salary on the last working day of December", () => {
    const s = salary({ paidFor: "next" });
    expect(paydayFor(s, "2027-01")).toEqual(utc(2026, 12, 31));
    expect(paydayFor(s, "2026-12")).toEqual(utc(2026, 11, 30));
  });
  it("combines working-day rules with arrears", () => {
    const s = salary({ paydayKind: "working_day", paydayDay: 3, paidFor: "previous" });
    expect(paydayFor(s, "2026-12")).toEqual(utc(2027, 1, 5)); // Fri 1, Mon 4, Tue 5
  });
});
