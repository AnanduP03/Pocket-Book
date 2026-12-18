"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type SegmentedOption<T extends string> = {
  value: T;
  label: React.ReactNode;
  /** Accessible name when `label` is not plain text (e.g. an icon). */
  ariaLabel?: string;
  /** Tooltip / extra hint. */
  title?: string;
};

type Props<T extends string> = {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name for the group (required: radiogroups need a name). */
  ariaLabel: string;
  size?: "sm" | "default";
  /** Stretch segments to fill the container width. */
  fullWidth?: boolean;
  disabled?: boolean;
  className?: string;
};

/**
 * Accessible segmented control (WAI-ARIA radio group pattern).
 *
 * - `role="radiogroup"` with `role="radio"` segments and `aria-checked`.
 * - Roving tabindex: only the selected segment is in the tab order; Arrow
 *   Left/Right/Up/Down move and select, Home/End jump to the ends.
 * - Segments are 44px tall on touch (coarse pointer / < sm) and compact on
 *   desktop.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = "default",
  fullWidth,
  disabled,
  className,
}: Props<T>) {
  const refs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  function move(to: number) {
    const n = options.length;
    if (n === 0) return;
    const idx = ((to % n) + n) % n;
    const opt = options[idx];
    if (!opt) return;
    onChange(opt.value);
    refs.current[idx]?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, i: number) {
    if (disabled) return;
    switch (e.key) {
      case "ArrowRight":
      case "ArrowDown":
        e.preventDefault();
        move(i + 1);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        e.preventDefault();
        move(i - 1);
        break;
      case "Home":
        e.preventDefault();
        move(0);
        break;
      case "End":
        e.preventDefault();
        move(options.length - 1);
        break;
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex gap-0.5 rounded-[var(--radius-input)] border border-(--border) bg-(--surface-2) p-0.5",
        fullWidth && "flex w-full",
        className,
      )}
    >
      {options.map((opt, i) => {
        const active = i === selectedIndex;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={opt.ariaLabel}
            title={opt.title}
            disabled={disabled}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[calc(var(--radius-input)-2px)] px-3 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring) disabled:cursor-not-allowed disabled:opacity-50",
              size === "sm"
                ? "text-xs sm:min-h-8"
                : "text-sm sm:min-h-9",
              fullWidth && "flex-1",
              active
                ? "bg-(--surface) text-(--text) shadow-sm"
                : "text-(--muted) hover:text-(--text)",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
