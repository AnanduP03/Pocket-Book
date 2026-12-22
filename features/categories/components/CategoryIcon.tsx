import { createElement } from "react";
import { resolveIcon } from "../lib/icons";
import { cn } from "@/lib/utils";

/**
 * A category's tile: its pastel as the fill, the icon in --on-category ink.
 * The pastels are light in every theme, so dark ink reads on all of them;
 * drawing the icon in the pastel itself was near-invisible in light mode.
 */
export function CategoryIcon({
  name,
  color,
  className,
  size = "md",
}: {
  name: string;
  color: string;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const dim = {
    sm: { box: "h-7 w-7 rounded-xs", icon: "h-3.5 w-3.5" },
    md: { box: "h-9 w-9 rounded-input", icon: "h-4 w-4" },
    lg: { box: "h-12 w-12 rounded-tile", icon: "h-6 w-6" },
  }[size];

  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center", dim.box, className)}
      style={{ backgroundColor: color, color: "var(--on-category)" }}
    >
      {createElement(resolveIcon(name), { className: dim.icon, strokeWidth: 2 })}
    </span>
  );
}
