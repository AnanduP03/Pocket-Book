"use client";

import { useEffect } from "react";
import { toast } from "sonner";

/**
 * One-off toast after the server recorded due auto-debits on this load.
 * Keyed in sessionStorage so a cached re-render of the same payload
 * (back navigation) doesn't announce it twice.
 */
export function AutoSettledToast({ count }: { count: number }) {
  useEffect(() => {
    if (count <= 0) return;
    const key = `pb-auto-settled:${new Date().toDateString()}:${count}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Storage unavailable: a duplicate toast is harmless.
    }
    toast.success(
      `${count} auto-debit${count === 1 ? "" : "s"} marked paid`,
      { description: "Use ⋮ → Mark unpaid on a bill if one didn't go through." },
    );
  }, [count]);
  return null;
}
