import { type ReactNode } from "react";

type Props = {
  /** @deprecated Eyebrows were dropped for a single header style; ignored. */
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
};

/** The one page-title header used by every top-level screen. Pushed
 *  screens use NavHeader (components/layout/BackLink) instead. */
export function PageHeader({ title, description, action }: Props) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <h1 className="font-display text-3xl tracking-tight text-(--text) sm:text-4xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-prose text-sm text-(--muted)">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}
