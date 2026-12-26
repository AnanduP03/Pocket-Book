import { CardsView } from "@/features/cards/components/CardsView";
import { fetchCards } from "@/features/cards/queries";
import { getSettings } from "@/db/repositories/settings";
import { settleDueAutoDebits } from "@/features/fixed/server/auto-settle";
import { requireUser } from "@/lib/auth/server";
import { todayInTimeZone } from "@/lib/format/date";

export const dynamic = "force-dynamic";

export default async function CardsPage() {
  const user = await requireUser();
  // Bills charged to a card land on its statement once they're recorded,
  // so record today's first (as Home and Bills do).
  const { timeZone, autoSettleAutoDebits } = await getSettings(user.id);
  if (autoSettleAutoDebits) {
    await settleDueAutoDebits(user.id, todayInTimeZone(timeZone), timeZone);
  }
  return <CardsView data={await fetchCards(user.id)} />;
}
