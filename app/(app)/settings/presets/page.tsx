import { getSettings } from "@/db/repositories/settings";
import { listCategories } from "@/db/repositories/categories";
import { requireUser } from "@/lib/auth/server";
import { PresetsScreen } from "@/features/settings/components/PresetsScreen";

export const dynamic = "force-dynamic";

export default async function PresetsSettingsPage() {
  const user = await requireUser();
  const [settings, categories] = await Promise.all([
    getSettings(user.id),
    listCategories(user.id),
  ]);
  return <PresetsScreen initial={settings} categories={categories} />;
}
