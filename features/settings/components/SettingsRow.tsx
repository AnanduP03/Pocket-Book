"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { type ReactNode } from "react";
import { cn } from "@/lib/utils";

type Props = {
  /** Leading glyph, e.g. <Palette className="h-4 w-4" />. */
  icon?: ReactNode;
  label: string;
  /** Secondary line under the label. */
  description?: string;
  /** Trailing value text (iOS grey detail), e.g. "INR". */
  value?: ReactNode;
  /** Renders the row as a push-navigation link. */
  href?: string;
  /** Renders the row as a button (e.g. to open a picker sheet). With
   *  `href`, runs on click before navigating (e.g. to close a sheet). */
  onClick?: () => void;
  /** Custom trailing element, rendered before the chevron. */
  trailing?: ReactNode;
  /** Force chevron on/off. Defaults to on for interactive rows. */
  showChevron?: boolean;
  destructive?: boolean;
  disabled?: boolean;
};

// `pb-list-row` is the density hook (see app/globals.css).
const ROW =
  "pb-list-row flex min-h-[44px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors";
const INTERACTIVE =
  "hover:bg-(--surface-2) active:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring) focus-visible:ring-inset";

/**
 * A single iOS-style settings row: icon + label (+ optional detail value) with a
 * chevron. Renders as a Link when `href` is set, a button when `onClick` is set,
 * or a static row otherwise. Touch target is at least 44px tall.
 */
export function SettingsRow({
  icon,
  label,
  description,
  value,
  href,
  onClick,
  trailing,
  showChevron,
  destructive,
  disabled,
}: Props) {
  const interactive = Boolean(href || onClick);
  const chevron = showChevron ?? interactive;

  const inner = (
    <>
      {icon ? (
        <span
          aria-hidden
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-input)] bg-(--accent)/30 text-(--text)"
        >
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block truncate text-sm font-medium",
            destructive ? "text-(--danger-fg)" : "text-(--text)",
          )}
        >
          {label}
        </span>
        {description ? (
          <span className="block truncate text-xs text-(--muted)">
            {description}
          </span>
        ) : null}
      </span>
      {value ? (
        <span className="shrink-0 truncate text-sm text-(--muted)">{value}</span>
      ) : null}
      {trailing ? <span className="shrink-0">{trailing}</span> : null}
      {chevron ? (
        <ChevronRight className="h-4 w-4 shrink-0 text-(--muted)" aria-hidden />
      ) : null}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        {...(onClick ? { onClick } : {})}
        transitionTypes={["nav-forward"]}
        className={cn(ROW, INTERACTIVE)}
      >
        {inner}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className={cn(ROW, INTERACTIVE, disabled && "opacity-50")}
      >
        {inner}
      </button>
    );
  }
  return <div className={ROW}>{inner}</div>;
}

/** Class list for a custom interactive element that must look like a
 *  SettingsRow (e.g. a Radix trigger that needs its own <button>). */
export const settingsRowClassName = cn(ROW, INTERACTIVE);
