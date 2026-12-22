import { getSettings } from "@/db/repositories/settings";
import { requireUser } from "@/lib/auth/server";
import { pushConfig } from "@/features/notifications/server/push";
import { DefaultsScreen } from "@/features/settings/components/DefaultsScreen";

export const dynamic = "force-dynamic";

export default async function DefaultsSettingsPage() {
  const user = await requireUser();
  const settings = await getSettings(user.id);
  return (
    <DefaultsScreen initial={settings} pushPublicKey={pushConfig()?.publicKey ?? null} />
  );
}
