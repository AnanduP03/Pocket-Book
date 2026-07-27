import {
  Palette,
  SlidersHorizontal,
  Zap,
  Target,
  Download,
  Upload,
  KeyRound,
  Info,
} from "lucide-react";
import { getSettings } from "@/db/repositories/settings";
import { listApiTokens } from "@/db/repositories/api-tokens";
import { requireUser } from "@/lib/auth/server";
import { PageHeader } from "@/components/layout/PageHeader";
import { SettingsSection } from "@/features/settings/components/SettingsSection";
import { SettingsRow } from "@/features/settings/components/SettingsRow";
import { AppearanceValue } from "@/features/settings/components/AppearanceValue";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireUser();
  const [settings, tokens] = await Promise.all([
    getSettings(user.id),
    listApiTokens(user.id),
  ]);

  const presetCount = settings.quickPresets.length;
  const goalCount = settings.savingsGoals.length;
  const tokenCount = tokens.length;

  return (
    <div className="flex flex-col gap-6">
      <div className="rise-in" style={{ animationDelay: "0ms" }}>
        <PageHeader
          eyebrow="Preferences"
          title="Settings"
          description="Personalize Pocketbook, manage your data, and control developer access."
        />
      </div>

      <div
        className="rise-in flex flex-col gap-6"
        style={{ animationDelay: "60ms" }}
      >
        <SettingsSection title="Preferences">
          <SettingsRow
            icon={<Palette className="h-4 w-4" />}
            label="Appearance"
            value={<AppearanceValue />}
            href="/settings/appearance"
          />
          <SettingsRow
            icon={<SlidersHorizontal className="h-4 w-4" />}
            label="Defaults"
            value={settings.defaultCurrency}
            href="/settings/defaults"
          />
          <SettingsRow
            icon={<Zap className="h-4 w-4" />}
            label="Quick log presets"
            value={`${presetCount} ${presetCount === 1 ? "preset" : "presets"}`}
            href="/settings/presets"
          />
          <SettingsRow
            icon={<Target className="h-4 w-4" />}
            label="Savings goals"
            value={`${goalCount} active`}
            href="/savings/goals"
          />
        </SettingsSection>

        <SettingsSection title="Data">
          <SettingsRow
            icon={<Download className="h-4 w-4" />}
            label="Export data"
            href="/settings/export"
          />
          <SettingsRow
            icon={<Upload className="h-4 w-4" />}
            label="Import data"
            value="Coming soon"
          />
        </SettingsSection>

        <SettingsSection title="Developer">
          <SettingsRow
            icon={<KeyRound className="h-4 w-4" />}
            label="API tokens"
            value={`${tokenCount} ${tokenCount === 1 ? "token" : "tokens"}`}
            href="/settings/developer"
          />
        </SettingsSection>

        <SettingsSection title="About">
          <SettingsRow
            icon={<Info className="h-4 w-4" />}
            label="About"
            href="/settings/about"
          />
        </SettingsSection>
      </div>
    </div>
  );
}
