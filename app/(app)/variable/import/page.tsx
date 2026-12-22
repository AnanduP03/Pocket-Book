import { listCategories } from "@/db/repositories/categories";
import { getSettings } from "@/db/repositories/settings";
import { ImportScreen } from "@/features/variable/components/import/ImportScreen";
import { requireUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function ImportFromScreenshotsPage() {
  const user = await requireUser();
  const [settings, categories] = await Promise.all([
    getSettings(user.id),
    listCategories(user.id),
  ]);
  return (
    <ImportScreen
      categories={categories.filter((c) => c.type === "Variable")}
      currency={settings.defaultCurrency}
      locale={settings.locale}
      timeZone={settings.timeZone}
    />
  );
}
