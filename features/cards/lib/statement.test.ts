import { describe, expect, it } from "vitest";
import {
  awaitingAmount,
  bestCardToday,
  cardStatements,
  closingDate,
  daysToPay,
  movedClosingDate,
  statementFor,
  statementsToShow,
  unpaidTotal,
} from "./statement";

const d = (y: number, m1: number, day: number) => new Date(Date.UTC(y, m1 - 1, day));
const iso = (x: Date) => x.toISOString().slice(0, 10);

describe("closingDate", () => {
  it("clamps to the month's last day", () => {
    expect(iso(closingDate(31, 2026, 3))).toBe("2026-04-30");
    expect(iso(closingDate(30, 2028, 1))).toBe("2028-02-29");
    expect(iso(closingDate(31, 2026, -1))).toBe("2025-12-31");
  });
});

describe("statementFor", () => {
  const rule = { statementDay: 15, dueDays: 20 };

  it("a spend on the closing day is on that statement", () => {
    const s = statementFor(rule, d(2026, 12, 15));
    expect([iso(s.opensOn), iso(s.closesOn), iso(s.dueOn)]).toEqual(["2026-11-16", "2026-12-15", "2027-01-04"]);
  });

  it("the day after closing starts the next statement, across a year end", () => {
    const s = statementFor(rule, d(2026, 12, 16));
    expect([iso(s.opensOn), iso(s.closesOn)]).toEqual(["2026-12-16", "2027-01-15"]);
  });

  it("a month-end card closes on the last day of short months", () => {
    const s = statementFor({ statementDay: 31, dueDays: 20 }, d(2026, 2, 10));
    expect([iso(s.opensOn), iso(s.closesOn)]).toEqual(["2026-02-01", "2026-02-28"]);
  });
});

describe("daysToPay and bestCardToday", () => {
  const cards = [
    { id: "start", statementDay: 2, dueDays: 20 },
    { id: "mid", statementDay: 15, dueDays: 20 },
    { id: "end", statementDay: 28, dueDays: 20 },
  ];

  it("counts to the due date of the statement a spend lands on", () => {
    expect(daysToPay(cards[1]!, d(2026, 12, 16))).toBe(50);
    expect(daysToPay(cards[1]!, d(2026, 12, 15))).toBe(20);
  });

  it("picks the card whose statement just closed", () => {
    expect(bestCardToday(cards, d(2026, 12, 3))!.card.id).toBe("start");
    expect(bestCardToday(cards, d(2026, 12, 16))!.card.id).toBe("mid");
    expect(bestCardToday(cards.slice(0, 1), d(2026, 12, 16))).toBeNull();
  });
});

describe("cardStatements", () => {
  const rule = { statementDay: 15, dueDays: 20 };
  const spends = [
    { date: d(2026, 11, 20), amountPaise: 1000 },
    { date: d(2026, 12, 15), amountPaise: 500 },
    { date: d(2026, 12, 20), amountPaise: 300 },
  ];

  it("totals each statement and marks the open one", () => {
    const s = cardStatements(rule, spends, [], d(2026, 12, 24), 1);
    expect(s.map((x) => [iso(x.closesOn), x.totalPaise, x.status])).toEqual([
      ["2027-01-15", 300, "open"],
      ["2026-12-15", 1500, "due"],
    ]);
    expect(s[1]!.daysToDue).toBe(11);
    expect(unpaidTotal(s)).toBe(1500);
  });

  it("knows paid, paid late, overdue and unknown statements", () => {
    const pay = (paidOn: Date) => [{ closesOn: d(2026, 12, 15), billedPaise: null, amountPaise: 1500, paidOn }];
    const at = d(2027, 1, 10);
    expect(cardStatements(rule, spends, pay(d(2026, 12, 20)), at, 1)[1]!.status).toBe("paid");
    expect(cardStatements(rule, spends, pay(d(2027, 1, 8)), at, 1)[1]!.status).toBe("paid_late");
    expect(cardStatements(rule, spends, [], at, 1)[1]!.status).toBe("overdue");
    expect(cardStatements(rule, [], [], at, 1)[1]!.status).toBe("unknown");
    expect(unpaidTotal(cardStatements(rule, spends, pay(d(2026, 12, 20)), at, 1))).toBe(0);
  });
});

describe("statements before the card was added", () => {
  it("drops those already past due, keeps the one still payable", () => {
    const s = cardStatements({ statementDay: 15, dueDays: 20 }, [], [], d(2026, 12, 24), 3, d(2026, 12, 24));
    expect(s.map((x) => iso(x.closesOn))).toEqual(["2027-01-15", "2026-12-15"]);
  });
});

describe("movedClosingDate", () => {
  it("moves to the nearest closing date on the new day", () => {
    expect(iso(movedClosingDate(d(2026, 12, 15), 15, 18))).toBe("2026-12-18");
    expect(iso(movedClosingDate(d(2026, 11, 28), 28, 2))).toBe("2026-12-02");
    expect(iso(movedClosingDate(d(2027, 1, 2), 2, 28))).toBe("2026-12-28");
    expect(iso(movedClosingDate(d(2026, 2, 28), 31, 30))).toBe("2026-02-28");
  });

  it("never puts two statements on one date", () => {
    for (let from = 1; from <= 31; from++) {
      for (let to = 1; to <= 31; to++) {
        const moved = Array.from({ length: 14 }, (_, m) =>
          movedClosingDate(closingDate(from, 2027, m), from, to).getTime(),
        );
        expect(new Set(moved).size).toBe(14);
      }
    }
  });
});

describe("the bank's bill amount", () => {
  const rule = { statementDay: 15, dueDays: 20 };
  const today = d(2026, 12, 24);
  const spends = [{ date: d(2026, 12, 10), amountPaise: 500 }];
  const rec = (billedPaise: number | null, paid = false) => [
    { closesOn: d(2026, 12, 15), billedPaise, amountPaise: paid ? 900 : null, paidOn: paid ? d(2026, 12, 20) : null },
  ];

  it("replaces the logged total and is what's owed", () => {
    const s = cardStatements(rule, spends, rec(900), today, 1);
    expect(s[1]).toMatchObject({ totalPaise: 900, loggedPaise: 500, billedPaise: 900, status: "due", payment: null });
    expect(unpaidTotal(s)).toBe(900);
    expect(cardStatements(rule, spends, rec(900, true), today, 1)[1]!.status).toBe("paid");
  });

  it("zero means nothing to pay, even with spends logged", () => {
    const s = cardStatements(rule, spends, rec(0), today, 1);
    expect(s[1]!.status).toBe("empty");
    expect(awaitingAmount(s)).toBeNull();
  });

  it("a generated bill with nothing on it waits for its amount until it's past due", () => {
    expect(awaitingAmount(cardStatements(rule, [], [], today))!.daysToDue).toBe(11);
    expect(awaitingAmount(cardStatements(rule, [], [], d(2027, 1, 8)))).toBeNull();
  });

  it("lists the open and latest bills, and older ones only with something on them", () => {
    expect(statementsToShow(cardStatements(rule, [], [], today)).map((x) => iso(x.closesOn))).toEqual([
      "2027-01-15",
      "2026-12-15",
    ]);
    const old = [{ date: d(2026, 10, 10), amountPaise: 100 }];
    expect(statementsToShow(cardStatements(rule, old, [], today))).toHaveLength(3);
  });
});
