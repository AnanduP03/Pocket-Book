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
    // Title and action share the first row at every width (on phones the
    // action used to drop under the description, a row of its own).
    <header className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-3 sm:items-end sm:gap-6">
        <h1 className="min-w-0 font-display text-3xl tracking-tight text-(--text) sm:text-4xl">
          {title}
        </h1>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {description ? (
        <p className="max-w-prose text-sm text-(--muted)">{description}</p>
      ) : null}
    </header>
  );
}
