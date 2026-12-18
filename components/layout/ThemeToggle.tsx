"use client";

import { useTheme } from "next-themes";
import { Moon, Sun, Monitor } from "lucide-react";
import { useMounted } from "@/lib/hooks/use-local-storage";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ORDER = ["light", "dark", "system"] as const;
type Mode = (typeof ORDER)[number];

const ICONS: Record<Mode, typeof Sun> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

const NAMES: Record<Mode, string> = {
  light: "light",
  dark: "dark",
  system: "system",
};

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();

  const current = (mounted ? theme : "system") as Mode;
  const Icon = ICONS[current] ?? Monitor;
  const next: Mode = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length] ?? "system";
  // The label names the action (what a press does), not the current state.
  const label = `Switch to ${NAMES[next]} theme (currently ${NAMES[current]})`;

  function cycle() {
    setTheme(next);
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={cycle}
      aria-label={label}
      title={label}
      className={cn(className)}
    >
      <Icon className="h-4 w-4" aria-hidden />
    </Button>
  );
}
