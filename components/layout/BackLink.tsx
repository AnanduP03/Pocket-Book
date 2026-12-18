import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  href: string;
  /** Visible label, named after the destination (e.g. "Settings"). */
  label: string;
  className?: string;
};

/**
 * The one back control used by pushed screens (Settings sub-screens, goal
 * detail, Insights): iOS-style "‹ Parent", 44px tall, accent-text colour
 * (>=4.5:1), with the back-directional view transition.
 */
export function BackLink({ href, label, className }: Props) {
  return (
    <Link
      href={href}
      transitionTypes={["nav-back"]}
      className={cn(
        "-ml-2 inline-flex h-11 w-fit items-center gap-0.5 rounded-[var(--radius-input)] px-2 text-sm font-medium text-(--accent-text) transition-colors hover:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)",
        className,
      )}
    >
      <ChevronLeft className="h-4 w-4" aria-hidden />
      {label}
    </Link>
  );
}

type NavHeaderProps = {
  back: { href: string; label: string };
  title: string;
  description?: string | undefined;
  action?: ReactNode;
  className?: string | undefined;
};

/** Pushed-screen header: BackLink above a PageHeader-styled title. */
export function NavHeader({
  back,
  title,
  description,
  action,
  className,
}: NavHeaderProps) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <BackLink href={back.href} label={back.label} />
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <h1 className="font-display text-3xl tracking-tight text-(--text) sm:text-4xl">
            {title}
          </h1>
          {description ? (
            <p className="mt-2 max-w-prose text-sm text-(--muted)">
              {description}
            </p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </header>
    </div>
  );
}
