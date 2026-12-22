/**
 * Theme registry: the one list of colour themes. The palettes themselves
 * live in app/theme.css as `:root.<id>` blocks. Isomorphic on purpose.
 *
 * To add a theme:
 *   1. Add a `:root.<id> { … }` block to app/theme.css that sets every
 *      semantic token (copy `:root.dark` and change the values).
 *   2. Add an entry below. next-themes, the Appearance screen and the
 *      browser theme-color all read from here.
 *   3. Run `pnpm vitest run lib/theme`: it fails if the block is missing a
 *      token, or if any pairing in THEME_PAIRINGS is below WCAG AA.
 */

export type ThemeDefinition = {
  /** Class put on <html>, and the value next-themes stores. */
  id: string;
  label: string;
  /** Native colour scheme (form controls, scrollbars). */
  colorScheme: "light" | "dark";
  /** Browser chrome colour. The contrast test checks it equals the theme's --bg. */
  themeColor: string;
};

export const THEMES = [
  { id: "light", label: "Light", colorScheme: "light", themeColor: "#f5f8f4" },
  { id: "dark", label: "Dark", colorScheme: "dark", themeColor: "#0f1512" },
] as const satisfies readonly ThemeDefinition[];

export type ThemeId = (typeof THEMES)[number]["id"];

export const THEME_IDS: string[] = THEMES.map((t) => t.id);

/** The theme used with no class on <html> and the OS in light mode. */
export const BASE_THEME_ID = "light" satisfies ThemeId;
/** The theme the OS dark preference selects before (or without) JavaScript. */
export const SYSTEM_DARK_THEME_ID = "dark" satisfies ThemeId;

export function findTheme(id: string | undefined): ThemeDefinition | undefined {
  return THEMES.find((t) => t.id === id);
}

/**
 * Every foreground/background pairing the UI uses, checked for WCAG AA in
 * every theme by lib/theme/themes.test.ts. Backgrounds written `token/NN`
 * are Tailwind tints (`bg-(--token)/NN`); the test paints them over both
 * --surface and --bg, since chips sit on cards and on the page.
 *
 * When a component starts using a new pairing, add it here.
 */
export const THEME_PAIRINGS: {
  fg: string;
  bg: string;
  kind: "text" | "ui";
}[] = [
  // Body and secondary text on every surface.
  ...["bg", "surface", "surface/95", "surface-2", "surface-2/30", "surface-2/40", "surface-2/60"].flatMap((bg) => [
    { fg: "text", bg, kind: "text" as const },
    { fg: "muted", bg, kind: "text" as const },
  ]),
  // Role colours used as text on surfaces.
  ...["accent-text", "success-text", "warning-text", "danger-text"].flatMap((fg) =>
    ["bg", "surface", "surface-2"].map((bg) => ({ fg, bg, kind: "text" as const })),
  ),
  // Ink on solid role fills (buttons, badges, banners).
  { fg: "on-accent", bg: "accent", kind: "text" },
  { fg: "on-success", bg: "success", kind: "text" },
  { fg: "on-warning", bg: "warning", kind: "text" },
  { fg: "on-danger", bg: "danger", kind: "text" },
  { fg: "on-accent", bg: "accent/95", kind: "text" },
  { fg: "on-warning", bg: "warning/95", kind: "text" },
  // Tinted chips and rows: main text, or the matching role text.
  ...["accent/20", "accent/25", "accent/30", "accent/40", "accent/45", "success/30", "success/40", "warning/40", "danger/40"].map(
    (bg) => ({ fg: "text", bg, kind: "text" as const }),
  ),
  { fg: "success-text", bg: "success/25", kind: "text" },
  { fg: "warning-text", bg: "warning/20", kind: "text" },
  { fg: "warning-text", bg: "warning/30", kind: "text" },
  { fg: "danger-text", bg: "danger/20", kind: "text" },
  { fg: "danger-text", bg: "danger/25", kind: "text" },
  // Selected segment: label on the raised fill, and the fill against its track.
  { fg: "text", bg: "surface-raised", kind: "text" },
  // Inverted (tooltips, toasts).
  { fg: "bg", bg: "text", kind: "text" },
  // Non-text: focus ring, control outlines, chart series and their icon chips.
  ...["ring", "control-border", "series-fixed", "series-variable", "series-free"].flatMap((fg) =>
    ["bg", "surface", "surface-2"].map((bg) => ({ fg, bg, kind: "ui" as const })),
  ),
  { fg: "series-fixed", bg: "series-fixed/20", kind: "ui" },
  { fg: "series-free", bg: "series-free/20", kind: "ui" },
];
