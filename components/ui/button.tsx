import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-input text-sm font-medium transition-[colors,transform] duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--bg) disabled:pointer-events-none disabled:text-(--muted) active:scale-[0.97]",
  {
    variants: {
      // Hierarchy: primary (one per screen region) > outline (secondary) >
      // ghost (tertiary, icon buttons, menus). secondary = filled neutral,
      // for toggles. danger only for the confirm step of a destructive action.
      variant: {
        primary:
          "bg-(--accent) text-(--on-accent) hover:bg-(--accent)/85 active:bg-(--accent)/90 disabled:bg-(--surface-2)",
        secondary:
          "bg-(--surface-2) text-(--text) hover:bg-(--border) disabled:bg-(--surface-2)",
        ghost: "hover:bg-(--surface-2) text-(--text)",
        danger:
          "bg-(--danger) text-(--on-danger) hover:bg-(--danger)/85 disabled:bg-(--surface-2)",
        // Secondary action. Its edge is the only thing marking it as a
        // control, so it uses --control-border (>=3:1), not the hairline.
        outline:
          "border border-(--control-border) bg-(--surface) text-(--text) hover:bg-(--surface-2) disabled:border-(--border) disabled:bg-(--surface-2)",
      },
      size: {
        // 44px on touch screens; 36px where there's a pointer.
        default: "h-11 px-4 py-2 lg:h-9",
        // 44px touch target on phones; compact 32px from sm+ where
        // pointer precision is higher.
        sm: "h-11 px-3 text-xs sm:h-8",
        lg: "h-11 px-6 text-base",
        // Mobile: 44px (Apple HIG floor). Desktop (sm+): 36px where pointer
        // precision is higher and screen real estate is tighter.
        icon: "h-11 w-11 sm:h-9 sm:w-9",
        // Always 44×44, regardless of breakpoint. Use for primary mobile
        // actions where the button stays a touch target on every viewport.
        "icon-touch": "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { buttonVariants };
