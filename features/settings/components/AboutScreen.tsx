"use client";

import { Info, Shield, FileText } from "lucide-react";
import { SettingsScreen } from "./SettingsScreen";
import { SettingsSection } from "./SettingsSection";
import { SettingsRow } from "./SettingsRow";

export function AboutScreen({ version }: { version: string }) {
  return (
    <SettingsScreen title="About" description="App version and legal.">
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
