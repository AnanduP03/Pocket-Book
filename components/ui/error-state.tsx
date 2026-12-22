"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The one inline error state (docs/design-system.md → States): what
 * happened in plain words, that nothing was lost, and a way to retry.
 * Announced to screen readers. Never shows raw error text.
 */
export function ErrorState({
  title = "Couldn't load this",
  description = "Check your connection and try again. Nothing you've saved is affected.",
  onRetry,
  retrying = false,
  className,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center gap-2 rounded-card border border-(--danger)/40 bg-(--surface) px-6 py-8 text-center",
        className,
      )}
    >
      <AlertCircle aria-hidden className="mb-1 h-6 w-6 text-(--danger-text)" />
      <p className="text-sm font-medium text-(--text)">{title}</p>
      <p className="max-w-sm text-sm text-pretty text-(--muted)">
        {description}
      </p>
      {onRetry ? (
        <Button
          type="button"
          variant="secondary"
          className="mt-2"
          onClick={onRetry}
          disabled={retrying}
        >
          {retrying ? "Trying…" : "Try again"}
        </Button>
      ) : null}
    </div>
  );
}
