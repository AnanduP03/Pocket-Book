import { type ReactNode } from "react";
import { NavHeader } from "@/components/layout/BackLink";

type Props = {
  title: string;
  description?: string;
  /** Where the back control returns to. Defaults to the settings hub. */
  backHref?: string;
  backLabel?: string;
  action?: ReactNode;
  children: ReactNode;
};

/**
 * Shell for a settings sub-screen: the shared BackLink ("‹ Settings") plus a
 * title, with a back-directional view transition. Body content is passed
 * as children.
 */
export function SettingsScreen({
  title,
  description,
  backHref = "/settings",
  backLabel = "Settings",
  action,
  children,
}: Props) {
  return (
    <div className="flex flex-col gap-6">
      <NavHeader
        className="rise-in"
        back={{ href: backHref, label: backLabel }}
        title={title}
        description={description}
        action={action}
      />
      {children}
    </div>
  );
}
