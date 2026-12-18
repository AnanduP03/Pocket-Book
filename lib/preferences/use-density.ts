"use client";

import { useCallback, useEffect } from "react";
import { useLocalStorageRaw, writeLocal } from "@/lib/hooks/use-local-storage";

const KEY = "pocketbook:density";
const ROOT_CLASS = "density-compact";

export type Density = "cozy" | "compact";

/**
 * UI density preference. "Cozy" is the default — generous padding and
 * comfortable type sizes, suited to scanning. "Compact" tightens cards,
 * list rows, and labels for power users who want to see more at once.
 *
 * Stored in localStorage (per-device preference, no server sync). The
 * hook mirrors the state onto `<html>` as the `density-compact` class so
 * a single CSS rule can adjust components everywhere.
 */
export function useDensity(): {
  density: Density;
  setDensity: (next: Density) => void;
} {
  const density: Density =
    useLocalStorageRaw(KEY) === "compact" ? "compact" : "cozy";

  useEffect(() => {
    document.documentElement.classList.toggle(
      ROOT_CLASS,
      density === "compact",
    );
  }, [density]);

  const setDensity = useCallback((next: Density) => {
    writeLocal(KEY, next);
  }, []);

  return { density, setDensity };
}
