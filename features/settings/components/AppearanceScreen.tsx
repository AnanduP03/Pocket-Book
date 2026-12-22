"use client";

import { useMounted } from "@/lib/hooks/use-local-storage";
import { useTheme } from "next-themes";
import { Sun, Moon, Monitor, Palette, EyeOff, LayoutGrid } from "lucide-react";
import { THEMES } from "@/lib/theme/themes";
import { Switch } from "@/components/ui/switch";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useCalmMode } from "@/lib/preferences/use-calm-mode";
import { useDensity, type Density } from "@/lib/preferences/use-density";
import { SettingsScreen } from "./SettingsScreen";
import { SettingsSection } from "./SettingsSection";
import { SettingsRow } from "./SettingsRow";
import { OptionList, type Option } from "./OptionList";
import { SettingsGroupTitle } from "./SettingsSection";

const THEME_ICONS: Record<string, typeof Sun> = { light: Sun, dark: Moon };

const THEME_OPTIONS: Option<string>[] = [
  {
    value: "system",
    label: "System",
    description: "Match your device",
    icon: <Monitor className="h-4 w-4" />,
  },
  // One row per registered theme (lib/theme/themes.ts).
  ...THEMES.map((t) => {
    const Icon = THEME_ICONS[t.id] ?? Palette;
    return { value: t.id, label: t.label, icon: <Icon className="h-4 w-4" /> };
  }),
];

const DENSITY_OPTIONS = [
  { value: "cozy", label: "Cozy" },
  { value: "compact", label: "Compact" },
] as const satisfies readonly { value: Density; label: string }[];

/** Theme, calm mode and density — the single home for display preferences
 *  (the profile sheet links here rather than duplicating the controls). */
export function AppearanceScreen() {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();
  const { calm, setCalm } = useCalmMode();
  const { density, setDensity } = useDensity();

  // Before mount `theme` is unknown; default the selection to System.
  const value = mounted ? theme ?? "system" : "system";

  return (
    <SettingsScreen
      title="Appearance"
      description="Choose how Pocketbook looks. Changes apply instantly."
    >
      <section className="flex flex-col gap-2">
        <SettingsGroupTitle>Theme</SettingsGroupTitle>
        <OptionList
          options={THEME_OPTIONS}
          value={value}
          onChange={setTheme}
          ariaLabel="Theme"
        />
      </section>

      <SettingsSection
        title="Display"
        footer="Stored on this device only."
      >
        <SettingsRow
          icon={<EyeOff className="h-4 w-4" />}
          label="Calm mode"
          description="Blur amounts so you can scan without dwelling on rupees."
          trailing={
            <Switch
              checked={calm}
              onCheckedChange={setCalm}
              ariaLabel="Calm mode"
            />
          }
        />
        <SettingsRow
          icon={<LayoutGrid className="h-4 w-4" />}
          label="Density"
          description="Compact tightens cards and rows."
          trailing={
            <SegmentedControl
              ariaLabel="Density"
              size="sm"
              options={DENSITY_OPTIONS}
              value={density}
              onChange={setDensity}
            />
          }
        />
      </SettingsSection>
    </SettingsScreen>
  );
}
