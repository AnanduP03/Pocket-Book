import { type ReactNode } from "react";
import { SectionLabel } from "@/components/layout/SectionLabel";

type Props = {
  /** Optional subtle uppercase header shown above the grouped rows. */
  title?: string;
  children: ReactNode;
  /** Optional caption rendered under the group, iOS-style. */
  footer?: ReactNode;
};

/**
 * A grouped settings section: a subtle header over a rounded container whose
 * child rows are separated by hairline dividers. Mirrors iOS Settings grouping.
 */
export function SettingsSection({ title, children, footer }: Props) {
  return (
    <section className="flex flex-col gap-2">
      {title ? <SectionLabel>{title}</SectionLabel> : null}
      <div className="divide-y divide-(--border) overflow-hidden rounded-[var(--radius-card)] border border-(--border) bg-(--surface)">
        {children}
      </div>
      {footer ? <p className="px-1 text-xs text-(--muted)">{footer}</p> : null}
    </section>
  );
}
