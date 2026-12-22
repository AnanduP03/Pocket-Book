import { type ReactNode } from "react";

type Props = {
  /** Group name in sentence case, shown above the rows. */
  title?: string;
  children: ReactNode;
  /** Optional caption rendered under the group, iOS-style. */
  footer?: ReactNode;
};

/** A settings group's name. Also used above non-row content (option lists). */
export function SettingsGroupTitle({ children }: { children: ReactNode }) {
  return <h2 className="px-1 text-sm font-semibold text-(--muted)">{children}</h2>;
}

/**
 * A grouped settings section: a quiet sentence-case title over a rounded
 * container whose rows are separated by hairlines. Mirrors iOS Settings.
 */
export function SettingsSection({ title, children, footer }: Props) {
  return (
    <section className="flex flex-col gap-2">
      {title ? <SettingsGroupTitle>{title}</SettingsGroupTitle> : null}
      <div className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
        {children}
      </div>
      {footer ? <p className="px-1 text-xs text-(--muted)">{footer}</p> : null}
    </section>
  );
}
