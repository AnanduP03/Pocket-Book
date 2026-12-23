import {
  awaitingAmount,
  bestCardToday,
  cardStatements,
  daysToPay,
  unpaidTotal,
  type CardSpend,
  type StatementRecord,
  type StatementView,
} from "./statement";

export type CardLike = {
  id: string;
  name: string;
  statementDay: number;
  dueDays: number;
  /** Removed from use; still listed while something on it is unpaid. */
  archived?: boolean;
  /** The day it was added (UTC midnight). */
  addedOn?: Date;
};

export type CardView<C extends CardLike = CardLike> = {
  card: C;
  /** Newest first: the open statement, then the last few closed ones. */
  statements: StatementView[];
  /** On the statement still open. */
  openPaise: number;
  /** Closed and not yet paid. */
  unpaidPaise: number;
  /** For a spend made today. */
  daysToPayToday: number;
};

export type CardsOverview<C extends CardLike = CardLike> = {
  cards: CardView<C>[];
  /** Closed statements waiting to be paid, across cards. */
  unpaidPaise: number;
  /** Spent on cards but not yet on a statement. */
  openPaise: number;
  /** Generated bills with no amount yet, so not in `unpaidPaise`. */
  awaitingAmount: number;
  /** The card that gives a spend made today the longest time to pay. */
  best: { cardId: string; days: number } | null;
};

/** Pure: every card's statements and the totals across them. */
export function buildCardsOverview<C extends CardLike>(
  cards: readonly C[],
  charges: readonly (CardSpend & { cardId: string })[],
  records: readonly (StatementRecord & { cardId: string })[],
  today: Date,
): CardsOverview<C> {
  const all = cards.map((card) => {
    const statements = cardStatements(
      card,
      charges.filter((c) => c.cardId === card.id),
      records.filter((p) => p.cardId === card.id),
      today,
      3,
      card.addedOn,
    );
    return {
      card,
      statements,
      openPaise: statements[0]?.totalPaise ?? 0,
      unpaidPaise: unpaidTotal(statements),
      daysToPayToday: daysToPay(card, today),
    };
  });
  // Removing a card doesn't clear what's owed on it.
  const views = all.filter((v) => !v.card.archived || v.unpaidPaise > 0 || v.openPaise > 0);
  const best = bestCardToday(cards.filter((c) => !c.archived), today);
  return {
    cards: views,
    unpaidPaise: views.reduce((s, v) => s + v.unpaidPaise, 0),
    openPaise: views.reduce((s, v) => s + v.openPaise, 0),
    awaitingAmount: views.filter((v) => !v.card.archived && awaitingAmount(v.statements)).length,
    best: best ? { cardId: best.card.id, days: best.days } : null,
  };
}

/** What the expense and bill forms need to know about a card. */
export type CardOption = { id: string; name: string; statementDay: number; dueDays: number };

export const toCardOption = (c: CardOption): CardOption => ({
  id: c.id,
  name: c.name,
  statementDay: c.statementDay,
  dueDays: c.dueDays,
});

export type CardsGlance = {
  /** Closed and unpaid + still building up: spent, but not yet left the bank. */
  totalPaise: number;
  /** The unpaid statement due soonest, if any. */
  next: { name: string; amountPaise: number; dueOn: Date; daysToDue: number } | null;
};

/** Home's one line about cards; null when nothing is on them. */
export function cardsGlance(o: CardsOverview): CardsGlance | null {
  const totalPaise = o.unpaidPaise + o.openPaise;
  if (totalPaise <= 0) return null;
  const owed = o.cards
    .flatMap((v) =>
      v.statements
        .filter((s) => s.status === "due" || s.status === "overdue")
        .map((s) => ({ name: v.card.name, amountPaise: s.totalPaise, dueOn: s.dueOn, daysToDue: s.daysToDue })),
    )
    .sort((a, b) => a.daysToDue - b.daysToDue);
  return { totalPaise, next: owed[0] ?? null };
}
