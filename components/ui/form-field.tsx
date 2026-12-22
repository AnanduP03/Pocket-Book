"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { AlertCircle } from "lucide-react";

export const FormField = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} data-form-field="" className={cn("flex flex-col gap-1.5", className)} {...props} />
  ),
);
FormField.displayName = "FormField";

export function FormError({ message }: { message?: string | undefined }) {
  const id = React.useId();
  const ref = React.useRef<HTMLParagraphElement>(null);

  // Tie the message to its field (WCAG 3.3.1 / 4.1.2): the control in the
  // same FormField gets aria-invalid and aria-describedby pointing here, so
  // screen readers announce the error on focus, not just once. Forms that
  // already set these keep working; we only add, and undo on unmount.
  React.useEffect(() => {
    if (!message) return;
    const field = ref.current?.closest("[data-form-field]");
    const control = field?.querySelector<HTMLElement>(
      'input:not([type="hidden"]), select, textarea, [role="combobox"], [role="radiogroup"]',
    );
    if (!control) return;
    const prevInvalid = control.getAttribute("aria-invalid");
    const prevDescribed = control.getAttribute("aria-describedby");
    control.setAttribute("aria-invalid", "true");
    control.setAttribute(
      "aria-describedby",
      [prevDescribed, id].filter(Boolean).join(" "),
    );
    return () => {
      if (prevInvalid === null) control.removeAttribute("aria-invalid");
      else control.setAttribute("aria-invalid", prevInvalid);
      if (prevDescribed === null) control.removeAttribute("aria-describedby");
      else control.setAttribute("aria-describedby", prevDescribed);
    };
  }, [message, id]);

  if (!message) return null;
  return (
    <p
      ref={ref}
      id={id}
      role="alert"
      className="pb-error-in flex items-center gap-1.5 text-xs font-medium text-(--danger-text)"
    >
      <AlertCircle className="h-3.5 w-3.5" aria-hidden />
      {message}
    </p>
  );
}

export function FormHint({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-(--muted)">{children}</p>;
}
