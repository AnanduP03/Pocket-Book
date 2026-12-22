import type { ReactNode } from "react";
import Link from "next/link";

type Props = {
  title: string;
  /** Optional "see all" link on the right of the label. */
  link?: { href: string; label: string };
  children: ReactNode;
  className?: string;
};

/** A labelled Home block: eyebrow title, optional link, then its card. */
export function HomeSection({ title, link, children, className }: Props) {
  return (
    <section aria-label={title} className={className ?? "flex flex-col gap-2"}>
      <div className="flex items-baseline justify-between px-1">
        <h2 className="eyebrow font-medium text-(--muted)">{title}</h2>
        {link ? (
          <Link
            href={link.href}
            className="-my-3 -mr-2 inline-flex min-h-11 items-center px-2 text-xs text-(--accent-text) underline-offset-2 hover:underline"
          >
            {link.label}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}
