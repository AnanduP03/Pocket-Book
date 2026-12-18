"use client";

import { useEffect } from "react";
import { useTheme } from "next-themes";

/** Must match --bg in app/globals.css (:root and .dark). */
const THEME_COLOR = { light: "#faf7f5", dark: "#16121c" } as const;

/**
 * Keeps <meta name="theme-color"> in step with the in-app theme. The
 * viewport export ships one tag per `prefers-color-scheme`, which is wrong
 * when the user picks a theme that differs from the OS. Every tag gets the
 * resolved colour, so whichever media query matches shows the right bar.
 */
export function ThemeColorSync() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (resolvedTheme !== "light" && resolvedTheme !== "dark") return;
    const color = THEME_COLOR[resolvedTheme];
    const tags = document.querySelectorAll<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    if (tags.length === 0) {
      const meta = document.createElement("meta");
      meta.name = "theme-color";
      meta.content = color;
      document.head.appendChild(meta);
      return;
    }
    tags.forEach((tag) => {
      tag.content = color;
    });
  }, [resolvedTheme]);

  return null;
}
