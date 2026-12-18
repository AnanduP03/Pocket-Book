"use client";

import { AlertCircle, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  /** Short, human message. Never pass raw error text from the server. */
  message?: string;
  /** Retry handler (e.g. React Query `refetch`). Hides the button if omitted. */
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
};

/**
 * Inline, in-place error state for a card or section whose data failed to
 * load. Announced politely; offers a retry instead of a dead end.
 */
export function InlineError({
  message = "Couldn’t load this right now.",
  onRetry,
  retrying,
  className,
}: Props) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "pb-card flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] border border-(--danger)/50 bg-(--surface) p-4",
        className,
      )}
      data-padding="default"
    >
      <AlertCircle className="h-5 w-5 shrink-0 text-(--danger-fg)" aria-hidden />
      <p className="min-w-0 flex-1 text-sm text-(--text)">{message}</p>
      {onRetry ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRetry}
          disabled={retrying}
        >
          <RotateCw
            className={cn("h-3.5 w-3.5", retrying && "animate-spin")}
            aria-hidden
          />
          {retrying ? "Retrying…" : "Try again"}
        </Button>
      ) : null}
    </div>
  );
}
