import {
  Palette,
  SlidersHorizontal,
  Zap,
  Tags,
  Download,
  KeyRound,
  Info,
} from "lucide-react";
import { getSettings } from "@/db/repositories/settings";
import { listApiTokens } from "@/db/repositories/api-tokens";
import { listCategories } from "@/db/repositories/categories";
import { requireUser } from "@/lib/auth/server";
import { PageHeader } from "@/components/layout/PageHeader";
import { SettingsSection } from "@/features/settings/components/SettingsSection";
import { SettingsRow } from "@/features/settings/components/SettingsRow";
import { AppearanceValue } from "@/features/settings/components/AppearanceValue";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const [settings, tokens, categories] = await Promise.all([
    getSettings(user.id),
    listApiTokens(user.id),
    listCategories(user.id),
  ]);

  const presetCount = settings.quickPresets.length;
  const tokenCount = tokens.length;
  const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

  return (
    <div className="flex flex-col gap-6 pb-20">
      <div className="rise-in">
        <PageHeader title="Settings" />
      </div>

      <div className="rise-in flex flex-col gap-6" style={{ animationDelay: "60ms" }}>
        <SettingsSection title="Preferences">
          <SettingsRow
            icon={<Palette className="h-4 w-4" />}
            label="Appearance"
            value={<AppearanceValue />}
            href="/settings/appearance"
          />
          <SettingsRow
            icon={<SlidersHorizontal className="h-4 w-4" />}
            label="Defaults and reminders"
            value={settings.defaultCurrency}
            href="/settings/defaults"
          />
          <SettingsRow
            icon={<Zap className="h-4 w-4" />}
            label="Quick log presets"
            value={plural(presetCount, "preset")}
            href="/settings/presets"
          />
          <SettingsRow
            icon={<Tags className="h-4 w-4" />}
            label="Categories"
            value={plural(categories.length, "category", "categories")}
            href="/categories"
          />
        </SettingsSection>

        <SettingsSection title="Your data">
          <SettingsRow
            icon={<Download className="h-4 w-4" />}
            label="Export data"
            href="/settings/export"
          />
          <SettingsRow
            icon={<KeyRound className="h-4 w-4" />}
            label="API tokens"
            description="Connect other apps"
            value={tokenCount > 0 ? plural(tokenCount, "token") : undefined}
            href="/settings/developer"
          />
        </SettingsSection>

        <SettingsSection>
          <SettingsRow
            icon={<Info className="h-4 w-4" />}
            label="About Pocketbook"
            href="/settings/about"
          />
        </SettingsSection>
      </div>
    </div>
  );
}
