"use client";

import { Keyboard } from "lucide-react";
import { emitAppEvent } from "@/lib/events";

/** Sidebar link to the shortcuts help (desktop; also opened with "?"). */
export function ShortcutsButton() {
  return (
    <button
      type="button"
      onClick={() => emitAppEvent("pocketbook:open-shortcuts")}
      className="flex min-h-9 items-center gap-2 rounded-input px-2 text-xs text-(--muted) transition-colors hover:text-(--text) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
    >
      <Keyboard aria-hidden className="h-4 w-4" />
      <span className="flex-1 text-left">Keyboard shortcuts</span>
      <kbd className="rounded-xs border border-(--border) px-1.5 font-sans text-[11px]">?</kbd>
    </button>
  );
}
