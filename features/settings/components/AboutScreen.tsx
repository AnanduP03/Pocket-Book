"use client";

import { Info, Shield, FileText } from "lucide-react";
import { SettingsScreen } from "./SettingsScreen";
import { SettingsSection } from "./SettingsSection";
import { SettingsRow } from "./SettingsRow";
import { AppIcon } from "@/components/brand/AppIcon";
import { Wordmark } from "@/components/brand/Wordmark";

export function AboutScreen({ version }: { version: string }) {
  return (
    <SettingsScreen title="About" description="App version and legal.">
      <div className="flex flex-col items-center gap-3 py-4 text-center">
        <AppIcon className="h-16 w-16" />
        <Wordmark className="h-6 w-auto text-(--text)" />
        <p className="text-sm text-(--muted)">Version {version}</p>
      </div>

      <SettingsSection>
        <SettingsRow
          icon={<Info className="h-4 w-4" />}
          label="Version"
          value={version}
        />
      </SettingsSection>

      <SettingsSection title="Legal">
        <SettingsRow
          icon={<Shield className="h-4 w-4" />}
          label="Privacy Policy"
          href="/settings/about/privacy"
        />
        <SettingsRow
          icon={<FileText className="h-4 w-4" />}
          label="Terms of Service"
          href="/settings/about/terms"
        />
      </SettingsSection>
    </SettingsScreen>
  );
}
