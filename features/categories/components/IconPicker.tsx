"use client";

import { ICON_NAMES, ICON_MAP, iconLabel, type IconName } from "../lib/icons";
import { cn } from "@/lib/utils";

/** Icon grid; the chosen one wears the category's colour, as it will in lists. */
export function IconPicker({
  value,
  color,
  onChange,
}: {
  value: string;
  color: string;
  onChange: (name: IconName) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Icon"
      className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1"
    >
      {ICON_NAMES.map((name) => {
        const Icon = ICON_MAP[name];
        const selected = value === name;
        return (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={iconLabel(name)}
            onClick={() => onChange(name)}
            className={cn(
              "flex h-11 items-center justify-center rounded-input transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)",
              !selected && "text-(--muted) hover:bg-(--surface-2) hover:text-(--text)",
            )}
            style={selected ? { backgroundColor: color, color: "var(--on-category)" } : undefined}
          >
            <Icon className="h-5 w-5" strokeWidth={selected ? 2.25 : 1.75} aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
