"use client";

import { CATEGORY_PALETTE } from "@/lib/theme/palette";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export function ColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Colour" className="grid grid-cols-8 gap-2">
      {CATEGORY_PALETTE.map((c) => {
        const selected = value.toUpperCase() === c.hex.toUpperCase();
        return (
          <button
            key={c.hex}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={c.name}
            onClick={() => onChange(c.hex)}
            className={cn(
              "flex aspect-square w-full max-w-11 items-center justify-center rounded-full transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface)",
              selected && "ring-2 ring-(--text) ring-offset-2 ring-offset-(--surface)",
            )}
            style={{ backgroundColor: c.hex, color: "var(--on-category)" }}
          >
            {selected ? <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden /> : null}
          </button>
        );
      })}
    </div>
  );
}
