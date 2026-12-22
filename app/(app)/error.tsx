"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    // Keep the raw error in the console for debugging; never on screen.
    console.error(error);
  }, [error]);

  return (
    <Card role="alert" className="flex flex-col items-start gap-4 border-(--danger)/50">
      <div className="flex items-start gap-3">
        <AlertCircle
          className="mt-0.5 h-5 w-5 shrink-0 text-(--danger-text)"
          aria-hidden
        />
        <div className="flex flex-col gap-1">
          <h1 className="text-base font-semibold text-(--text)">
            This page didn&rsquo;t load
          </h1>
          <p className="text-sm text-(--muted)">
            Your data is safe. Try again, or head back Home.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={reset}>
          Try again
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard">Go to Home</Link>
        </Button>
      </div>

      {error.digest ? (
        <div className="flex flex-col gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={showDetails}
            onClick={() => setShowDetails((v) => !v)}
            className="-ml-3 text-(--muted)"
          >
            {showDetails ? "Hide details" : "Show details"}
          </Button>
          {showDetails ? (
            <p className="select-text font-mono text-xs text-(--muted)">
              Reference: {error.digest}
            </p>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
