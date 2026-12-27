"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Opens a new page at its top. Next.js leaves the scroll alone when the new
 * page's top is already on screen, which a short loading skeleton makes true;
 * Chrome then puts the old position back once the full page is in. Going back
 * or forward keeps the browser's restored position.
 */
export function ScrollToTop() {
  const pathname = usePathname();
  const shown = useRef(pathname);
  const poppedTo = useRef<string | null>(null);

  useEffect(() => {
    const onPop = () => {
      poppedTo.current = window.location.pathname;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useLayoutEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    const wentBack = poppedTo.current === pathname;
    poppedTo.current = null;
    if (!wentBack && !window.location.hash) window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}
