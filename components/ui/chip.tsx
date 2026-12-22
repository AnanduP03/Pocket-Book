import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Selectable pill for filters and category pickers (docs/design-system.md →
 * Chips). One size (36px tall, above the 24px target minimum), one
 * selected look. Pass `aria-pressed` for multi-select or
 * `role="radio"` + `aria-checked` for single-select groups.
 */
export function chipClassName(selected: boolean, className?: string) {
  return cn(
    "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)",
    selected
      ? "border-(--accent) bg-(--accent)/35 text-(--text)"
      : "border-(--border) bg-(--surface) text-(--muted) hover:bg-(--surface-2) hover:text-(--text)",
    className,
  );
}

export const Chip = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean }
>(({ selected, className, type = "button", ...props }, ref) => (
  <button ref={ref} type={type} className={chipClassName(selected, className)} {...props} />
));
Chip.displayName = "Chip";
