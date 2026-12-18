"use client";

import { useId, useState, type ReactNode } from "react";
import { AlertCircle, ChevronRight, SkipForward } from "lucide-react";
import { cn } from "@/lib/utils";

export type SectionTone = "danger" | "warning" | "muted";

type Props = {
  id?: string;
  title: string;
  count: number;
  tone?: SectionTone;
  /** When true the section body collapses behind a tappable header. */
  collapsible?: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
};

const TONE_CLASS: Record<SectionTone, string> = {
  danger: "text-(--danger-fg)",
  warning: "text-(--warning-fg)",
  muted: "text-(--muted)",
};

/**
 * List section wrapper for the bills list. Renders a plain labelled group
 * for the always-visible sections (Overdue / Upcoming / Skipped) and a
 * tappable disclosure for the settled ones (Paid / Ended), reusing the
 * grid-template-rows collapse animation from CollapsibleSection.
 */
export function BillSection({
  id,
  title,
  count,
  tone = "muted",
  collapsible = false,
  defaultOpen = false,
  children,
}: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const Icon = tone === "danger" ? AlertCircle : tone === "warning" ? SkipForward : null;

  if (!collapsible) {
    return (
      <section aria-labelledby={id}>
        <h2
          id={id}
          className={cn(
            "mb-2 flex items-center gap-1.5 text-caption font-semibold uppercase tracking-[0.18em]",
            TONE_CLASS[tone],
          )}
        >
          {Icon ? <Icon className="h-3 w-3" aria-hidden /> : null}
          {title} ({count})
        </h2>
        {children}
      </section>
    );
  }

  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="m-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center gap-1.5 text-left text-caption font-semibold uppercase tracking-[0.18em] text-(--muted) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--bg)"
        >
          <ChevronRight
            aria-hidden
            className={cn(
              "h-3.5 w-3.5 shrink-0 transition-transform duration-200 motion-reduce:transition-none",
              open && "rotate-90",
            )}
          />
          {title} ({count})
        </button>
      </h2>
      <div
        id={panelId}
        className="grid"
        style={{
          gridTemplateRows: open ? "1fr" : "0fr",
          transition: "grid-template-rows 200ms ease",
        }}
        aria-hidden={!open}
      >
        <div className="overflow-hidden">
          <div className="pt-2">{children}</div>
        </div>
      </div>
    </section>
  );
}
