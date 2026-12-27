import "server-only";
import { cache } from "react";
import { listCardCharges, listCardPayments, listCards, type PlainCard } from "@/db/repositories/cards";
import { getSettings } from "@/db/repositories/settings";
import { requireUser } from "@/lib/auth/server";
import { addUtcDays, todayInTimeZone } from "@/lib/format/date";
import { buildCardsOverview, type CardsOverview } from "./lib/view";

export type CardsPageData = CardsOverview<PlainCard> & {
  currency: string;
  locale: string;
  today: Date;
};

/** Four statements back is at most ~5 months of charges and marks. */
const LOOKBACK_DAYS = 160;

export async function fetchCards(userId?: string): Promise<CardsPageData> {
  return loadCards(userId ?? (await requireUser()).id);
}

/** Once per page render: Home's card and its bell both ask. */
const loadCards = cache(async (uid: string): Promise<CardsPageData> => {
  const settings = await getSettings(uid);
  const today = todayInTimeZone(settings.timeZone);
  const since = addUtcDays(today, -LOOKBACK_DAYS);
  const [cards, charges, payments] = await Promise.all([
    listCards(uid, { includeArchived: true }),
    listCardCharges(uid, since),
    listCardPayments(uid, since),
  ]);
  return {
    ...buildCardsOverview(
      cards.map((c) => ({ ...c, addedOn: todayInTimeZone(settings.timeZone, c.createdAt) })),
      charges,
      payments,
      today,
    ),
    currency: settings.defaultCurrency,
    locale: settings.locale,
    today,
  };
});
