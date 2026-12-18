"use client";

import { Check } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useRef } from "react";
import { cn } from "@/lib/utils";

export type Option<T extends string | number> = {
  value: T;
  label: string;
  description?: string;
  icon?: ReactNode;
};

type Props<T extends string | number> = {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  /** Arrow keys select as they move (default). Pass false when selecting
   *  has a side effect such as closing a picker sheet: arrows then only
   *  move focus and Enter/Space selects. */
  selectOnFocus?: boolean;
};

/**
 * A radio-style selection list with a trailing checkmark on the active option.
 * Reused by the Appearance screen and by picker sheets. Each row is >=44px.
 */
export function OptionList<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
  selectOnFocus = true,
}: Props<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const selected = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  // WAI-ARIA radio group: arrows move + select, Home/End jump.
  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const n = options.length;
    let to: number | null = null;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") to = (i + 1) % n;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") to = (i - 1 + n) % n;
    else if (e.key === "Home") to = 0;
    else if (e.key === "End") to = n - 1;
    if (to === null) return;
    e.preventDefault();
    const opt = options[to];
    if (!opt) return;
    if (selectOnFocus) onChange(opt.value);
    refs.current[to]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="divide-y divide-(--border) overflow-hidden rounded-[var(--radius-card)] border border-(--border) bg-(--surface)"
    >
      {options.map((opt, i) => {
        const active = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={i === selected ? 0 : -1}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className="pb-list-row flex min-h-[44px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-(--surface-2) active:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring) focus-visible:ring-inset"
          >
            {opt.icon ? (
              <span
                aria-hidden
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-input)] bg-(--accent)/30 text-(--text)"
              >
                {opt.icon}
              </span>
            ) : null}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-(--text)">
                {opt.label}
              </span>
              {opt.description ? (
                <span className="block truncate text-xs text-(--muted)">
                  {opt.description}
                </span>
              ) : null}
            </span>
            <Check
              className={cn(
                "h-4 w-4 shrink-0 text-(--accent-text) transition-opacity",
                active ? "opacity-100" : "opacity-0",
              )}
              aria-hidden
            />
          </button>
        );
      })}
    </div>
  );
}
