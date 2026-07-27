"use client";

import { Check } from "lucide-react";
import { type ReactNode } from "react";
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
}: Props<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="divide-y divide-(--border) overflow-hidden rounded-[var(--radius-card)] border border-(--border) bg-(--surface)"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className="flex min-h-[44px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-(--surface-2) active:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring) focus-visible:ring-inset"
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
                "h-4 w-4 shrink-0 text-(--accent) transition-opacity",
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
