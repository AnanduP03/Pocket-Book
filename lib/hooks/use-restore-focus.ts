"use client";

import { useCallback, useRef } from "react";

// Last element focused outside any dialog. Fallback for content that
// autofocuses a field before Radix's open event fires, by which time the
// active element is already inside the dialog.
let lastOutside: HTMLElement | null = null;
if (typeof document !== "undefined") {
  document.addEventListener(
    "focusin",
    (e) => {
      const t = e.target;
      if (
        t instanceof HTMLElement &&
        !t.closest('[role="dialog"], [role="alertdialog"]')
      ) {
        lastOutside = t;
      }
    },
    true,
  );
}

/**
 * Radix returns focus on close only to a `Dialog.Trigger`. Most of our
 * dialogs and sheets open from plain buttons (or keyboard shortcuts), so
 * without this, closing one drops keyboard and screen-reader users at the
 * top of the page (WCAG 2.4.3).
 *
 * Records the focused element in `onOpenAutoFocus` (Radix fires it before
 * moving focus in) and restores it in `onCloseAutoFocus`. A consumer's own
 * handlers run first; if one calls `preventDefault()` on close it has
 * handled focus and we stay out of the way.
 */
export function useRestoreFocus(
  onOpenAutoFocus?: (event: Event) => void,
  onCloseAutoFocus?: (event: Event) => void,
) {
  const opener = useRef<HTMLElement | null>(null);
  const onOpen = useCallback(
    (event: Event) => {
      const el = document.activeElement;
      const content = event.currentTarget;
      const inside =
        content instanceof Node && el instanceof Node && content.contains(el);
      opener.current =
        el instanceof HTMLElement && el !== document.body && !inside
          ? el
          : lastOutside;
      onOpenAutoFocus?.(event);
    },
    [onOpenAutoFocus],
  );
  const onClose = useCallback(
    (event: Event) => {
      onCloseAutoFocus?.(event);
      // Radix skips the open event when the content already holds focus
      // (an autofocused field), so fall back to the last outside focus.
      const el = opener.current ?? lastOutside;
      opener.current = null;
      if (event.defaultPrevented) return;
      if (el?.isConnected) {
        event.preventDefault();
        el.focus({ preventScroll: true });
      }
    },
    [onCloseAutoFocus],
  );
  return { onOpenAutoFocus: onOpen, onCloseAutoFocus: onClose };
}
