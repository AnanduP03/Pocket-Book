import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The one empty state (docs/design-system.md → States). Says what this
 * place is for, in the user's terms, and offers the next step.
 *
 * - `title`: what's empty ("No bills yet", "Nothing matches").
 * - `description`: why it matters or what to do, one or two sentences.
 * - `action`: a button or link; for filtered lists, "Clear filters".
 * - `icon`: optional, decorative (hidden from screen readers).
 * - `size="sm"`: inside cards and sheets.
 */
export function EmptyState({
  title,
  description,
  action,
  icon,
  size = "default",
  className,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  size?: "default" | "sm";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-2 rounded-card border border-dashed border-(--border) bg-(--surface) text-center",
        size === "sm" ? "px-4 py-6" : "px-6 py-10",
        className,
      )}
    >
      {icon ? (
        <span
          aria-hidden
          className="mb-1 inline-flex h-10 w-10 items-center justify-center rounded-full bg-(--surface-2) text-(--muted) [&>svg]:h-5 [&>svg]:w-5"
        >
          {icon}
        </span>
      ) : null}
      <p className="text-sm font-medium text-(--text)">{title}</p>
      {description ? (
        <p className="max-w-sm text-sm text-pretty text-(--muted)">
          {description}
        </p>
      ) : null}
      {action ? (
        <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>
      ) : null}
    </div>
  );
}
