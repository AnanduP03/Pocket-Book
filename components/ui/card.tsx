import { cn } from "@/lib/utils";
import { type HTMLAttributes, forwardRef } from "react";

export type CardPadding = "none" | "sm" | "md" | "lg" | "default";

const PADDING: Record<CardPadding, string> = {
  none: "",
  sm: "p-3",
  md: "p-4",
  lg: "p-5",
  default: "p-4 sm:p-6",
};

export type CardProps = HTMLAttributes<HTMLDivElement> & {
  /** Inner padding. `default` = p-4 / sm:p-6, `lg` = p-5 (dashboard
   *  tiles), `md` = p-4, `sm` = p-3, `none` for edge-to-edge content.
   *  Compact density (`.density-compact`) tightens all but `none`. */
  padding?: CardPadding;
  /** Dashed border for empty / call-to-action states. */
  dashed?: boolean;
};

/** Single source of truth for the surface card: radius, border, surface
 *  colour and padding. Carries the `.pb-card` density hook. */
export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ className, padding = "default", dashed, ...props }, ref) => (
    <div
      ref={ref}
      data-padding={padding}
      className={cn(
        "pb-card rounded-[var(--radius-card)] border border-(--border) bg-(--surface)",
        dashed && "border-dashed",
        PADDING[padding],
        className,
      )}
      {...props}
    />
  ),
);
Card.displayName = "Card";

export const CardHeader = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2",
        className,
      )}
      {...props}
    />
  ),
);
CardHeader.displayName = "CardHeader";

export const CardTitle = forwardRef<HTMLHeadingElement, HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h2
      ref={ref}
      className={cn("text-lg font-semibold tracking-tight text-(--text)", className)}
      {...props}
    />
  ),
);
CardTitle.displayName = "CardTitle";

export const CardDescription = forwardRef<HTMLParagraphElement, HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => (
    <p
      ref={ref}
      className={cn("text-sm text-(--muted)", className)}
      {...props}
    />
  ),
);
CardDescription.displayName = "CardDescription";

export const CardContent = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("text-sm text-(--text)", className)} {...props} />
  ),
);
CardContent.displayName = "CardContent";
