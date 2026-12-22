"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { emitAppEvent } from "@/lib/events";
import { GO_TO } from "@/lib/shortcuts";

const ROUTES: Record<string, string> = Object.fromEntries(
  GO_TO.map((g) => [g.key, g.href]),
);

/** j / k: move focus through the current list's rows (Spending). */
function moveInList(step: 1 | -1): boolean {
  const rows = [...document.querySelectorAll<HTMLElement>("main [data-list-row]")].filter(
    (el) => el.offsetParent !== null,
  );
  if (rows.length === 0) return false;
  const at = rows.indexOf(document.activeElement as HTMLElement);
  const next = rows[at === -1 ? (step === 1 ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, at + step))];
  next?.focus();
  next?.scrollIntoView({ block: "nearest" });
  return true;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return false;
}

/** Focus this page's own visible search box; false when there isn't one. */
function focusFirstSearch(): boolean {
  const candidates = document.querySelectorAll<HTMLInputElement>(
    'main input[type="search"], main input[placeholder*="Find" i], main input[placeholder*="Search" i]',
  );
  for (const el of candidates) {
    if (el.offsetParent === null) continue; // hidden (e.g. the phone-only field)
    el.focus();
    el.select();
    return true;
  }
  return false;
}

function focusQuickAdd() {
  const el = document.querySelector<HTMLInputElement>("#quick-add-amount");
  if (el) {
    el.focus();
    el.select();
    return true;
  }
  return false;
}

export function KeyboardShortcuts() {
  const router = useRouter();
  const armedRef = useRef(false);
  const armedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function disarm() {
      armedRef.current = false;
      if (armedTimeoutRef.current) {
        clearTimeout(armedTimeoutRef.current);
        armedTimeoutRef.current = null;
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      // ⌘K / Ctrl+K: global search, from anywhere (even while typing).
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        emitAppEvent("pocketbook:open-search");
        disarm();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      // A dialog or sheet has the user's attention: letters stay inert
      // behind it (Esc and its own keys still work).
      if (
        document.querySelector(
          '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]',
        )
      )
        return;

      if (e.key === "?") {
        e.preventDefault();
        emitAppEvent("pocketbook:open-shortcuts");
        disarm();
        return;
      }

      if (!armedRef.current && (e.key === "j" || e.key === "k")) {
        if (moveInList(e.key === "j" ? 1 : -1)) e.preventDefault();
        return;
      }

      // "/": this page's search if it has one, otherwise global search.
      if (e.key === "/") {
        e.preventDefault();
        if (!focusFirstSearch()) emitAppEvent("pocketbook:open-search");
        disarm();
        return;
      }

      if (e.key.toLowerCase() === "n") {
        if (focusQuickAdd()) {
          e.preventDefault();
          disarm();
          return;
        }
        e.preventDefault();
        emitAppEvent("pocketbook:open-quick-log");
        disarm();
        return;
      }

      if (armedRef.current) {
        const path = ROUTES[e.key.toLowerCase()];
        if (path) {
          e.preventDefault();
          router.push(path);
        }
        disarm();
        return;
      }

      if (e.key.toLowerCase() === "g") {
        armedRef.current = true;
        armedTimeoutRef.current = setTimeout(disarm, 1500);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      disarm();
    };
  }, [router]);

  return null;
}
