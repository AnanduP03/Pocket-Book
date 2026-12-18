"use client";

import { useCalmMode } from "@/lib/preferences/use-calm-mode";
import { useDensity } from "@/lib/preferences/use-density";

/**
 * Mounted once in the app shell so the calm-mode and density classes are
 * mirrored onto <html> on every screen — not only while a component that
 * happens to read the preference is on screen.
 */
export function PreferencesRoot() {
  useCalmMode();
  useDensity();
  return null;
}
