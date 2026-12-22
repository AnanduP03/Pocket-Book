import { getSettings } from "@/db/repositories/settings";
import { IncomeScreen } from "@/features/income/components/IncomeScreen";
import { loadIncomeOverview } from "@/features/income/server/overview";
import { requireUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function IncomePage({
  searchParams,
}: {
  searchParams: Promise<{ add?: string }>;
}) {
  const { add } = await searchParams;
  const user = await requireUser();
  const [overview, settings] = await Promise.all([loadIncomeOverview(user.id), getSettings(user.id)]);
  return <IncomeScreen
      initial={overview}
      currency={settings.defaultCurrency}
      locale={settings.locale}
      openAdd={add === "oneoff" ? "oneoff" : add === "regular" ? "regular" : null}
    />;
}
