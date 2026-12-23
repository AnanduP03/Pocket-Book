"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "./ConfirmDialog";

type Destructive = {
  /** e.g. "Delete bill", "Remove budget". */
  label: string;
  disabled?: boolean;
} & (
  | {
      /** Asked once before `onConfirm` runs. */
      confirmTitle: string;
      confirmDescription?: string;
      confirmLabel?: string;
      onConfirm: () => void;
      onClick?: never;
    }
  | {
      /** For a delete that brings its own dialog (e.g. reassigning a
       *  category's expenses). */
      onClick: () => void;
      confirmTitle?: never;
      confirmDescription?: never;
      confirmLabel?: never;
      onConfirm?: never;
    }
);

type Props = {
  /** What the primary button says, naming the action: "Add bill",
   *  "Save changes". Replaced by "Saving…" while pending. */
  submitLabel: ReactNode;
  pending?: boolean;
  submitDisabled?: boolean;
  /** Omit to make the primary button submit the surrounding form. */
  onSubmit?: () => void;
  onCancel: () => void;
  /** Only when editing something that exists. */
  destructive?: Destructive | null | undefined;
};

/**
 * The one footer every form sheet uses. Phone: the primary action on top,
 * Cancel under it, the destructive action last. Wider screens: the
 * destructive action on the left, Cancel and the primary action on the
 * right. Destructive actions always take one confirm step.
 */
export function SheetFormFooter({
  submitLabel,
  pending = false,
  submitDisabled = false,
  onSubmit,
  onCancel,
  destructive,
}: Props) {
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="mt-auto flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center">
      {destructive ? (
        <Button
          type="button"
          variant="ghost"
          className="w-full text-(--danger-text) hover:text-(--danger-text) sm:mr-auto sm:w-auto"
          disabled={pending || destructive.disabled}
          onClick={() => (destructive.onClick ? destructive.onClick() : setConfirming(true))}
        >
          {destructive.label}
        </Button>
      ) : null}
      <Button type="button" variant="ghost" className="w-full sm:ml-auto sm:w-auto" onClick={onCancel} disabled={pending}>
        Cancel
      </Button>
      <Button
        type={onSubmit ? "button" : "submit"}
        className="w-full sm:w-auto"
        onClick={onSubmit}
        disabled={pending || submitDisabled}
      >
        {pending ? "Saving…" : submitLabel}
      </Button>

      {destructive && destructive.confirmTitle ? (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={destructive.confirmTitle}
          description={destructive.confirmDescription}
          confirmLabel={destructive.confirmLabel ?? destructive.label}
          destructive
          onConfirm={() => {
            setConfirming(false);
            destructive.onConfirm?.();
          }}
        />
      ) : null}
    </div>
  );
}
