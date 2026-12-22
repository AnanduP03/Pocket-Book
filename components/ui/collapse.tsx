import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Props = {
  open: boolean;
  id?: string;
  children: ReactNode;
  className?: string;
};

/**
 * Height-animated disclosure panel (grid-template-rows 0fr → 1fr, so no
 * measuring). Closed content is `inert`: hidden from screen readers *and*
 * out of the tab order, which aria-hidden alone doesn't do.
 */
export function Collapse({ open, id, children, className }: Props) {
  return (
    <div
      id={id}
      className={cn(
        "grid transition-[grid-template-rows,opacity] duration-(--dur-base) ease-(--ease-standard) motion-reduce:transition-none",
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
      )}
      inert={!open}
    >
      <div className={cn("min-h-0 overflow-hidden", className)}>{children}</div>
    </div>
  );
}
