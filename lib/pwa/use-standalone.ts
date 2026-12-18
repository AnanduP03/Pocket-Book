"use client";

import { useSyncExternalStore } from "react";

type LegacyNavigator = Navigator & { standalone?: boolean };

function subscribe(cb: () => void): () => void {
  const mql = window.matchMedia("(display-mode: standalone)");
  mql.addEventListener("change", cb);
  return () => mql.removeEventListener("change", cb);
}

function getSnapshot(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as LegacyNavigator).standalone === true
  );
}

/**
 * Returns true when the app is running as an installed PWA — either via the
 * standard `display-mode: standalone` media query, or iOS Safari's legacy
 * `navigator.standalone` flag. SSR returns `false` so install hints stay
 * hidden on first paint and only appear after we know we're not standalone.
 */
export function useStandalone(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
