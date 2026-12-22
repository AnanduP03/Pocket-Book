import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AA, composite, contrastRatio, parseHex, type Rgb } from "./contrast";
import {
  BASE_THEME_ID,
  SYSTEM_DARK_THEME_ID,
  THEME_PAIRINGS,
  THEMES,
} from "./themes";

const css = readFileSync(join(__dirname, "../../app/theme.css"), "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);

/** Declarations of the first rule whose selector is exactly `selector`. */
function block(selector: string): Record<string, string> {
  const re = new RegExp(`(?:^|[\\s}])${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`);
  const m = re.exec(css);
  if (!m) throw new Error(`No "${selector}" block in app/theme.css`);
  const decls: Record<string, string> = {};
  for (const [, name, value] of m[1]!.matchAll(/(--[a-z0-9-]+|color-scheme)\s*:\s*([^;]+);/g)) {
    decls[name!] = value!.trim();
  }
  return decls;
}

const themeSelector = (id: string) => (id === BASE_THEME_ID ? ":root" : `:root.${id}`);
const palettes = Object.fromEntries(THEMES.map((t) => [t.id, block(themeSelector(t.id))]));
const tokenNames = Object.keys(palettes[BASE_THEME_ID]!).filter((k) => k.startsWith("--")).sort();

describe("theme.css structure", () => {
  it("defines a base palette with semantic tokens", () => {
    expect(tokenNames.length).toBeGreaterThan(10);
  });

  it.each(THEMES.map((t) => [t.id]))("%s sets exactly the base token set", (id) => {
    const names = Object.keys(palettes[id]!).filter((k) => k.startsWith("--")).sort();
    expect(names).toEqual(tokenNames);
  });

  it.each(THEMES.map((t) => [t.id, t.colorScheme]))("%s declares color-scheme %s", (id, scheme) => {
    expect(palettes[id]!["color-scheme"]).toBe(scheme);
  });

  it("keeps the no-JS system-dark block identical to the dark theme", () => {
    expect(block(":root:not(.light)")).toEqual(palettes[SYSTEM_DARK_THEME_ID]);
  });

  it.each(THEMES.map((t) => [t.id, t.themeColor]))("%s themeColor matches its --bg", (id, color) => {
    expect(palettes[id]!["--bg"]!.toLowerCase()).toBe(color.toLowerCase());
  });

  it("uses only #rrggbb literals, so every token can be contrast-checked", () => {
    for (const p of Object.values(palettes)) {
      for (const name of tokenNames) expect(p[name], name).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});

describe.each(THEMES.map((t) => [t.id]))("WCAG AA contrast — %s", (id) => {
  const p = palettes[id]!;
  const color = (token: string): Rgb => {
    const v = p[`--${token}`];
    if (!v) throw new Error(`Pairing uses unknown token --${token}`);
    return parseHex(v);
  };

  it.each(THEME_PAIRINGS.map((x) => [x.fg, x.bg, x.kind]))("%s on %s (%s)", (fg, bg, kind) => {
    const [base, pct] = bg.split("/");
    // A tint is painted over whatever is beneath it; check the worst case.
    const backdrops = pct
      ? ["surface", "bg"].map((under) => composite(color(base!), Number(pct) / 100, color(under)))
      : [color(base!)];
    const worst = Math.min(...backdrops.map((b) => contrastRatio(color(fg), b)));
    expect(Number(worst.toFixed(2))).toBeGreaterThanOrEqual(AA[kind]);
  });
});
