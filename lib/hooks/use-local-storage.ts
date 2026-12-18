"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";

/**
 * localStorage exposed as an external store, so components can read a
 * persisted value during render without the `useEffect(() => setState(...))`
 * dance (which paints a wrong first frame and costs an extra render).
 *
 * The server snapshot is always `null`, so hydration matches the server HTML
 * and React then re-renders with the real value.
 */

const listeners = new Set<() => void>();

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function readLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeLocal(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable (private mode, quota) — keep going in-memory only */
  }
  for (const l of listeners) l();
}

/** Raw string value of `key`, or `null` (unset, unavailable, or on the server). */
export function useLocalStorageRaw(key: string): string | null {
  const getSnapshot = useCallback(() => readLocal(key), [key]);
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

/** JSON array of strings persisted under `key`. */
export function useLocalStorageStrings(
  key: string,
): [string[], (next: string[]) => void] {
  const raw = useLocalStorageRaw(key);
  const value = useMemo(() => {
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === "string")
        : [];
    } catch {
      return [];
    }
  }, [raw]);
  const set = useCallback(
    (next: string[]) => writeLocal(key, JSON.stringify(next)),
    [key],
  );
  return [value, set];
}

/** Subscribe to a CSS media query (and optionally a custom check). */
export function useMediaQuery(query: string, serverValue = false): boolean {
  const sub = useCallback(
    (cb: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener("change", cb);
      return () => mql.removeEventListener("change", cb);
    },
    [query],
  );
  return useSyncExternalStore(
    sub,
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}

/** False during SSR and hydration, true afterwards. */
export function useMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}
