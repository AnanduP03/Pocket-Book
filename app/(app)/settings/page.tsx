import { getSettings } from "@/db/repositories/settings";
import { listCategories } from "@/db/repositories/categories";
import { SettingsForm } from "@/features/settings/components/SettingsForm";
import { ExportPanel } from "@/features/settings/components/ExportPanel";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireUser } from "@/lib/auth/server";
import { headers } from "next/headers";
import { listApiTokens } from "@/db/repositories/api-tokens";
import { ApiTokensPanel } from "@/features/settings/components/ApiTokensPanel";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const [settings, categories, tokens, headerList] = await Promise.all([
    getSettings(user.id),
    listCategories(user.id),
    listApiTokens(user.id),
    headers(),
  ]);

  const host = headerList.get("host") ?? "localhost:3000";
  const proto = headerList.get("x-forwarded-proto") ?? "http";
  const baseUrl = `${proto}://${host}`;

  return (
    <div className="flex flex-col gap-6">
      <div className="rise-in" style={{ animationDelay: "0ms" }}>
        <PageHeader
          eyebrow="Preferences"
          title="Settings"
          description="Tune the look, defaults, and starting day of your week. Changes save to your account and apply everywhere."
        />
      </div>

      <SettingsForm initial={settings} categories={categories} />

      <div className="rise-in" style={{ animationDelay: "120ms" }}>
        <ExportPanel />
      </div>

      <div className="rise-in" style={{ animationDelay: "180ms" }}>
        <ApiTokensPanel initial={tokens} baseUrl={baseUrl} />
      </div>
    </div>
  );
}
