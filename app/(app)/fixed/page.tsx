import { ProfileMenu } from "@/components/layout/ProfileMenu";
import { listCategories } from "@/db/repositories/categories";
import { listFixed } from "@/db/repositories/fixed";
import { listPaymentsAttributedToRange } from "@/db/repositories/payments";
import { getSettings } from "@/db/repositories/settings";
import { fetchAutoDebitNeedsConfirm } from "@/features/fixed/actions";
import { FixedListView } from "@/features/fixed/components/FixedListView";
import { AutoSettledToast } from "@/features/fixed/components/AutoSettledToast";
import { settleDueAutoDebits } from "@/features/fixed/server/auto-settle";
import { requireUser } from "@/lib/auth/server";
import {
  startOfMonthUtc,
  startOfNextMonthUtc,
  todayInTimeZone,
} from "@/lib/format/date";

export const dynamic = "force-dynamic";

export default async function FixedPage() {
  const user = await requireUser();
  const settingsP = getSettings(user.id);
  // Due auto-debits are recorded before the list is read, so they show as
  // paid (and drop out of the confirm prompt) on this very load.
  const autoSettledP = settingsP.then((s) =>
    s.autoSettleAutoDebits
      ? settleDueAutoDebits(user.id, todayInTimeZone(s.timeZone))
      : 0,
  );
  const itemsP = autoSettledP.then(() => listFixed(user.id));
  // Month payments only wait on the two reads they need, not the whole
  // batch, so the page does one round of parallel queries (no waterfall).
  const paymentsP = Promise.all([itemsP, settingsP]).then(
    ([items, settings]) => {
      const today = todayInTimeZone(settings.timeZone);
      // By cycle, not paid date: the summary attributes each payment to the
      // cycle it settles (features/fixed/lib/fixed-spend.ts).
      const ids = new Set(items.map((f) => f.id));
      return listPaymentsAttributedToRange(
        user.id,
        startOfMonthUtc(today),
        startOfNextMonthUtc(today),
      ).then((rows) => rows.filter((p) => ids.has(p.fixedExpenseId)));
    },
  );
  const [items, autoDebit, categories, settings, monthPayments, autoSettled] =
    await Promise.all([
      itemsP,
      autoSettledP.then(() => fetchAutoDebitNeedsConfirm()),
      listCategories(user.id),
      settingsP,
      paymentsP,
      autoSettledP,
    ]);

  return (
    <>
      <AutoSettledToast count={autoSettled} />
      <FixedListView
        headerAction={
          <div className="lg:hidden">
            <ProfileMenu />
          </div>
        }
        initial={items}
        initialAutoDebit={autoDebit}
        initialMonthPayments={monthPayments}
        categories={categories}
        defaultCurrency={settings.defaultCurrency}
        defaultLocale={settings.locale}
        timeZone={settings.timeZone}
      />
    </>
  );
}
