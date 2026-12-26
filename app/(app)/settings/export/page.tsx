import { getSettings } from "@/db/repositories/settings";
import { ExportScreen } from "@/features/settings/components/ExportScreen";
import { requireUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function ExportSettingsPage() {
  const user = await requireUser();
  const { timeZone } = await getSettings(user.id);
  return <ExportScreen timeZone={timeZone} />;
}
