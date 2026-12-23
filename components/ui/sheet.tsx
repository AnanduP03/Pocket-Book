"use client";

import * as React from "react";
import { useRestoreFocus } from "@/lib/hooks/use-restore-focus";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export const Sheet = Dialog.Root;
export const SheetTrigger = Dialog.Trigger;
export const SheetClose = Dialog.Close;

export type SheetSide = "left" | "right" | "bottom";

type SheetContentProps = React.ComponentPropsWithoutRef<
  typeof Dialog.Content
> & {
  /** Forms and detail sheets use the default, "bottom": a bottom sheet on
   *  phones and a centred panel from sm up. */
  side?: SheetSide;
  /** Something typed hasn't been saved. Tapping outside, Esc or the close
   *  button then asks before throwing it away. A Cancel button in the
   *  form is an explicit choice and closes without asking. */
  dirty?: boolean;
};

export const SheetContent = React.forwardRef<
  React.ElementRef<typeof Dialog.Content>,
  SheetContentProps
>(({ className, children, side = "bottom", dirty = false, ...props }, ref) => {
  const restoreFocus = useRestoreFocus(
    props.onOpenAutoFocus,
    props.onCloseAutoFocus,
  );
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const [askingDiscard, setAskingDiscard] = React.useState(false);
  const { onInteractOutside, onEscapeKeyDown } = props;
  return (
    <Dialog.Portal>
      <Dialog.Overlay
        className={cn(
          "sheet-overlay fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]",
        )}
      />
      <Dialog.Content
        ref={ref}
        data-side={side}
        aria-describedby={undefined}
        className={cn(
          "sheet-content fixed z-50 flex flex-col gap-6 bg-(--surface) px-6 shadow-sheet focus:outline-none",
          // Right/left sheets fill the height — on devices with a notch / Dynamic
          // Island the title + close button would slide under it without
          // safe-area-top padding. --safe-top falls back to 0 on desktop so the
          // visual padding stays at 1.5rem there.
          side === "right" &&
            "inset-y-0 right-0 h-full w-full max-w-md border-l border-(--border) pb-6 pt-[calc(var(--safe-top)+1.5rem)]",
          side === "left" &&
            "inset-y-0 left-0 h-full w-full max-w-md border-r border-(--border) pb-6 pt-[calc(var(--safe-top)+1.5rem)]",
          side === "bottom" &&
            // Bottom sheets: rounded top, capped at 85dvh, scroll internally.
            // From sm up they become a centred floating panel: a numpad or
            // form stretched across a tablet or desktop is hard to use.
            "inset-x-0 bottom-0 max-h-[85dvh] w-full gap-4 overflow-y-auto rounded-t-card border-t border-(--border) pt-6 pb-[calc(var(--safe-bottom)+1.5rem)] sm:bottom-4 sm:mx-auto sm:max-w-lg sm:rounded-card sm:border sm:pb-6",
          className,
        )}
        {...props}
        {...restoreFocus}
        onInteractOutside={(e) => {
          onInteractOutside?.(e);
          if (dirty && !e.defaultPrevented) {
            e.preventDefault();
            setAskingDiscard(true);
          }
        }}
        onEscapeKeyDown={(e) => {
          onEscapeKeyDown?.(e);
          if (dirty && !e.defaultPrevented) {
            e.preventDefault();
            setAskingDiscard(true);
          }
        }}
      >
        {children}
        {/* Closes for real once a discard is confirmed. */}
        <Dialog.Close ref={closeRef} className="hidden" tabIndex={-1} aria-hidden />
        <DiscardDialog
          open={askingDiscard}
          onKeep={() => setAskingDiscard(false)}
          onDiscard={() => {
            setAskingDiscard(false);
            closeRef.current?.click();
          }}
        />
        <Dialog.Close
          aria-label="Close"
          onClick={(e) => {
            if (dirty) {
              e.preventDefault();
              setAskingDiscard(true);
            }
          }}
          className={cn(
            "absolute right-2 flex h-11 w-11 items-center justify-center rounded-input text-(--muted) transition-colors hover:bg-(--surface-2) hover:text-(--text) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)",
            side === "bottom" ? "top-2" : "top-[calc(var(--safe-top)+0.5rem)]",
          )}
        >
          <X className="h-4 w-4" aria-hidden />
        </Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal>
  );
});
SheetContent.displayName = "SheetContent";

/** "Discard changes?" asked over a sheet with unsaved input. */
function DiscardDialog({
  open,
  onKeep,
  onDiscard,
}: {
  open: boolean;
  onKeep: () => void;
  onDiscard: () => void;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => (o ? null : onKeep())}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/40" />
        <Dialog.Content
          role="alertdialog"
          className="fixed left-1/2 top-1/2 z-[61] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-card border border-(--border) bg-(--surface) p-5 shadow-sheet focus:outline-none"
        >
          <div className="flex flex-col gap-1.5">
            <Dialog.Title className="text-lg font-semibold tracking-tight text-(--text)">
              Discard changes?
            </Dialog.Title>
            <Dialog.Description className="text-sm text-(--muted)">
              What you typed here hasn&apos;t been saved.
            </Dialog.Description>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={onKeep}>
              Keep editing
            </Button>
            <Button type="button" variant="danger" onClick={onDiscard}>
              Discard
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function SheetHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1.5", className)} {...props} />;
}

export const SheetTitle = React.forwardRef<
  React.ElementRef<typeof Dialog.Title>,
  React.ComponentPropsWithoutRef<typeof Dialog.Title>
>(({ className, ...props }, ref) => (
  <Dialog.Title
    ref={ref}
    className={cn(
      "text-lg font-semibold tracking-tight text-(--text)",
      className,
    )}
    {...props}
  />
));
SheetTitle.displayName = "SheetTitle";

export const SheetDescription = React.forwardRef<
  React.ElementRef<typeof Dialog.Description>,
  React.ComponentPropsWithoutRef<typeof Dialog.Description>
>(({ className, ...props }, ref) => (
  <Dialog.Description
    ref={ref}
    className={cn("text-sm text-(--muted)", className)}
    {...props}
  />
));
SheetDescription.displayName = "SheetDescription";

export function SheetFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "mt-auto flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}
