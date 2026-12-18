"use client";

import { useCallback, useEffect } from "react";
import { useLocalStorageRaw, writeLocal } from "@/lib/hooks/use-local-storage";

const KEY = "pocketbook:calm-mode";
const ROOT_CLASS = "calm-amounts";

/**
 * Calm mode is a UX safety valve: when on, the app blurs all currency
 * amounts so the user can scan their dashboard for *status* without
 * dwelling on exact rupees. Useful on tight months or when revisiting
 * the app after a stressful weekend.
 *
 * State lives in localStorage (no server round-trip — it's a UI
 * preference, not a profile setting). The hook also toggles a class on
 * `<html>` so any `.pb-amount` element across the app blurs in unison
 * via a single CSS rule.
 */
export function useCalmMode(): {
  calm: boolean;
  toggle: () => void;
  setCalm: (next: boolean) => void;
} {
  const calm = useLocalStorageRaw(KEY) === "1";

  // Mirror state to <html> class so CSS can target globally.
  useEffect(() => {
    document.documentElement.classList.toggle(ROOT_CLASS, calm);
  }, [calm]);

  const setCalm = useCallback((next: boolean) => {
    writeLocal(KEY, next ? "1" : "0");
  }, []);

  const toggle = useCallback(() => setCalm(!calm), [calm, setCalm]);

  return { calm, toggle, setCalm };
}
