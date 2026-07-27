import { listReceivables, sumRecoveredByReceivable } from "@/db/repositories/receivables";
import { getSettings } from "@/db/repositories/settings";
import { ReceivablesListView } from "@/features/receivables/components/ReceivablesListView";
import { requireUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function ReceivablesPage() {
  const user = await requireUser();
  const [items, recoveredMap, settings] = await Promise.all([
    listReceivables(user.id),
    sumRecoveredByReceivable(user.id),
    getSettings(user.id),
  ]);

  return (
    <ReceivablesListView
      initial={items}
      initialRecovered={Object.fromEntries(recoveredMap)}
      defaultCurrency={settings.defaultCurrency}
      defaultLocale={settings.locale}
      savingsGoals={settings.savingsGoals}
    />
  );
}
