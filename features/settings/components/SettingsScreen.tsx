"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { type ReactNode } from "react";

type Props = {
  title: string;
  description?: string;
  /** Where the back control returns to. Defaults to the settings hub. */
  backHref?: string;
  backLabel?: string;
  children: ReactNode;
};

/**
 * Shell for a settings sub-screen: an iOS-style back control ("‹ Settings")
 * plus a title, with a back-directional view transition. Body content is passed
 * as children.
 */
export function SettingsScreen({
  title,
  description,
  backHref = "/settings",
  backLabel = "Settings",
  children,
}: Props) {
  return (
    <div className="flex flex-col gap-6">
      <div className="rise-in">
        <Link
          href={backHref}
          transitionTypes={["nav-back"]}
          className="-ml-2 mb-3 inline-flex h-11 items-center gap-0.5 rounded-[var(--radius-input)] px-2 text-sm font-medium text-(--accent) transition-colors hover:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          {backLabel}
        </Link>
        <h1 className="font-display text-3xl tracking-tight text-(--text)">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-prose text-sm text-(--muted)">{description}</p>
        ) : null}
      </div>
      {children}
    </div>
  );
}
