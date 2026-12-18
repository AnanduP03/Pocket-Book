import { listCategories } from "@/db/repositories/categories";
import { listFixed } from "@/db/repositories/fixed";
import { listPaymentsForRange } from "@/db/repositories/payments";
import { getSettings } from "@/db/repositories/settings";
import { fetchAutoDebitNeedsConfirm } from "@/features/fixed/actions";
import { FixedListView } from "@/features/fixed/components/FixedListView";
import { requireUser } from "@/lib/auth/server";
import {
  startOfMonthUtc,
  startOfNextMonthUtc,
  todayInTimeZone,
} from "@/lib/format/date";

export const dynamic = "force-dynamic";

export default async function FixedPage() {
  const user = await requireUser();
  const itemsP = listFixed(user.id);
  const settingsP = getSettings(user.id);
  // Month payments only wait on the two reads they need, not the whole
  // batch, so the page does one round of parallel queries (no waterfall).
  const paymentsP = Promise.all([itemsP, settingsP]).then(([items, settings]) => {
    const today = todayInTimeZone(settings.timeZone);
    return listPaymentsForRange(
      user.id,
      items.map((f) => f.id),
      startOfMonthUtc(today),
      startOfNextMonthUtc(today),
    );
  });
  const [items, autoDebit, categories, settings, monthPayments] =
    await Promise.all([
      itemsP,
      fetchAutoDebitNeedsConfirm(),
      listCategories(user.id),
      settingsP,
      paymentsP,
    ]);

  return (
    <FixedListView
      initial={items}
      initialAutoDebit={autoDebit}
      initialMonthPayments={monthPayments}
      categories={categories}
      defaultCurrency={settings.defaultCurrency}
      defaultLocale={settings.locale}
      timeZone={settings.timeZone}
    />
  );
}
