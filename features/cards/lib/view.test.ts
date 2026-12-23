import { describe, expect, it } from "vitest";
import { buildCardsOverview, cardsGlance } from "./view";

const d = (y: number, m1: number, day: number) => new Date(Date.UTC(y, m1 - 1, day));

describe("buildCardsOverview", () => {
  const cards = [
    { id: "a", name: "Axis", statementDay: 2, dueDays: 20 },
    { id: "h", name: "HDFC", statementDay: 15, dueDays: 20 },
  ];
  const charges = [
    { cardId: "a", date: d(2026, 11, 20), amountPaise: 4000 },
    { cardId: "h", date: d(2026, 12, 10), amountPaise: 2500 },
    { cardId: "h", date: d(2026, 12, 20), amountPaise: 700 },
  ];

  it("totals what's unpaid and what's still on open statements", () => {
    const o = buildCardsOverview(cards, charges, [], d(2026, 12, 24));
    // Axis closed 2 Dec with 4000 (due 22 Dec, unpaid); HDFC closed 15 Dec with 2500.
    expect(o.unpaidPaise).toBe(6500);
    expect(o.openPaise).toBe(700);
    expect(o.cards.find((c) => c.card.id === "a")!.statements[1]!.status).toBe("overdue");
    expect(o.best).toEqual({ cardId: "h", days: 42 });
  });

  it("a paid statement drops out of what's owed", () => {
    const o = buildCardsOverview(
      cards,
      charges,
      [{ cardId: "a", closesOn: d(2026, 12, 2), billedPaise: null, amountPaise: 4000, paidOn: d(2026, 12, 5) }],
      d(2026, 12, 24),
    );
    expect(o.unpaidPaise).toBe(2500);
  });
});

describe("removed cards and Home's line", () => {
  const card = { id: "a", name: "Axis", statementDay: 15, dueDays: 20, archived: true };
  const today = d(2026, 12, 24);

  it("keeps a removed card until what's on it is paid", () => {
    const charges = [{ cardId: "a", date: d(2026, 12, 10), amountPaise: 900 }];
    expect(buildCardsOverview([card], charges, [], today).unpaidPaise).toBe(900);
    const paid = [{ cardId: "a", closesOn: d(2026, 12, 15), billedPaise: null, amountPaise: 900, paidOn: d(2026, 12, 20) }];
    expect(buildCardsOverview([card], charges, paid, today).cards).toHaveLength(0);
  });

  it("sums unpaid and open, names the soonest due, and is null when clear", () => {
    const o = buildCardsOverview(
      [card, { ...card, id: "b", name: "HDFC", statementDay: 20 }],
      [
        { cardId: "a", date: d(2026, 12, 10), amountPaise: 900 },
        { cardId: "b", date: d(2026, 12, 18), amountPaise: 500 },
        { cardId: "b", date: d(2026, 12, 22), amountPaise: 50 },
      ],
      [],
      today,
    );
    expect(cardsGlance(o)).toMatchObject({ totalPaise: 1450, next: { name: "Axis", amountPaise: 900, daysToDue: 11 } });
    expect(cardsGlance(buildCardsOverview([card], [], [], today))).toBeNull();
  });
});

describe("bills with no amount yet", () => {
  it("are counted separately, and not for removed cards", () => {
    const card = { id: "a", name: "Axis", statementDay: 13, dueDays: 20 };
    const today = d(2026, 12, 24);
    const o = buildCardsOverview([card, { ...card, id: "b", archived: true }], [], [], today);
    expect([o.awaitingAmount, o.unpaidPaise]).toEqual([1, 0]);
    const billed = [{ cardId: "a", closesOn: d(2026, 12, 13), billedPaise: 700, amountPaise: null, paidOn: null }];
    const after = buildCardsOverview([card], [], billed, today);
    expect([after.awaitingAmount, after.unpaidPaise]).toEqual([0, 700]);
    expect(cardsGlance(after)!.next).toMatchObject({ amountPaise: 700, daysToDue: 9 });
  });
});
