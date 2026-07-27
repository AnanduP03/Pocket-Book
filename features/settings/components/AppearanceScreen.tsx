"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Sun, Moon, Monitor } from "lucide-react";
import { SettingsScreen } from "./SettingsScreen";
import { OptionList, type Option } from "./OptionList";

const THEME_OPTIONS: Option<string>[] = [
  {
    value: "system",
    label: "System",
    description: "Match your device",
    icon: <Monitor className="h-4 w-4" />,
  },
  { value: "light", label: "Light", icon: <Sun className="h-4 w-4" /> },
  { value: "dark", label: "Dark", icon: <Moon className="h-4 w-4" /> },
];

export function AppearanceScreen() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Before mount `theme` is unknown; default the selection to System.
  const value = mounted ? theme ?? "system" : "system";

  return (
    <SettingsScreen
      title="Appearance"
      description="Choose how Pocketbook looks. Changes apply instantly."
    >
      <OptionList
        options={THEME_OPTIONS}
        value={value}
        onChange={setTheme}
        ariaLabel="Theme"
      />
    </SettingsScreen>
  );
}
