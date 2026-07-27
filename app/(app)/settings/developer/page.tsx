import { headers } from "next/headers";
import { listApiTokens } from "@/db/repositories/api-tokens";
import { requireUser } from "@/lib/auth/server";
import { SettingsScreen } from "@/features/settings/components/SettingsScreen";
import { ApiTokensPanel } from "@/features/settings/components/ApiTokensPanel";

export const dynamic = "force-dynamic";

export default async function DeveloperSettingsPage() {
  const user = await requireUser();
  const [tokens, headerList] = await Promise.all([
    listApiTokens(user.id),
    headers(),
  ]);

  const host = headerList.get("host") ?? "localhost:3000";
  const proto = headerList.get("x-forwarded-proto") ?? "http";
  const baseUrl = `${proto}://${host}`;

  return (
    <SettingsScreen
      title="Developer"
      description="Personal access tokens for the external REST API."
    >
      <ApiTokensPanel initial={tokens} baseUrl={baseUrl} />
    </SettingsScreen>
  );
}
