/**
 * WCAG 2.x contrast math. Pure and isomorphic: used by the theme contrast
 * test, safe to use anywhere else.
 */

export type Rgb = readonly [number, number, number]; // 0–1 sRGB channels

export function parseHex(hex: string): Rgb {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Expected #rrggbb, got "${hex}"`);
  const n = Number.parseInt(m[1]!, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** WCAG relative luminance. */
export function relativeLuminance([r, g, b]: Rgb): number {
  const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Contrast ratio, 1–21. Order of arguments doesn't matter. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * `top` at `alpha` (0–1) painted over an opaque `bottom`: what a Tailwind
 * tint such as `bg-(--accent)/30` looks like on screen. (Tailwind mixes with
 * `transparent` in oklab, which keeps the colour and only lowers alpha, so
 * plain sRGB alpha compositing is the right model.)
 */
export function composite(top: Rgb, alpha: number, bottom: Rgb): Rgb {
  return [0, 1, 2].map((i) => top[i]! * alpha + bottom[i]! * (1 - alpha)) as unknown as Rgb;
}

/** WCAG AA minimums. */
export const AA = {
  /** Body text (1.4.3). */
  text: 4.5,
  /** Icons, focus rings, control outlines, chart marks (1.4.11). */
  ui: 3,
} as const;
