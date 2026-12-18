"use client";

import { useMounted } from "@/lib/hooks/use-local-storage";
import { useTheme } from "next-themes";

const LABELS: Record<string, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};

/**
 * Trailing value for the Appearance hub row. Theme lives in next-themes
 * (client-only), so this small component reads it and renders the label.
 */
export function AppearanceValue() {
  const { theme } = useTheme();
  const mounted = useMounted();
  if (!mounted) return null;
  return <>{LABELS[theme ?? "system"] ?? "System"}</>;
}
