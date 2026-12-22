"use client";

import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { emitAppEvent } from "@/lib/events";

/** Opens global search. `variant="bar"` is the sidebar's labelled field;
 *  `icon` is the round header button used on phones. */
export function SearchButton({ variant = "icon", className }: { variant?: "icon" | "bar"; className?: string }) {
  const open = () => emitAppEvent("pocketbook:open-search");
  if (variant === "bar") {
    return (
      <button
        type="button"
        onClick={open}
        className={cn(
          "flex min-h-10 w-full items-center gap-2 rounded-input border border-(--border) bg-(--bg) px-3 text-sm text-(--muted) transition-colors hover:text-(--text) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)",
          className,
        )}
      >
        <Search aria-hidden className="h-4 w-4" />
        <span className="flex-1 text-left">Search</span>
        <kbd className="rounded-xs border border-(--border) px-1.5 font-sans text-[11px]">⌘K</kbd>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={open}
      aria-label="Search"
      className={cn(
        "inline-flex h-11 w-11 items-center justify-center rounded-full border border-(--border) bg-(--surface) text-(--text) transition-colors hover:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)",
        className,
      )}
    >
      <Search aria-hidden className="h-4 w-4" />
    </button>
  );
}
