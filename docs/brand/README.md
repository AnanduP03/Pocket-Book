# Pocketbook logo

**The idea:** a P whose round bowl is a pocket holding a coin. It stands for your money, kept, and for Pocketbook's promise to show what's really yours.

The code copy of the mark is `lib/brand/logo.ts`, used by `components/brand/LogoMark.tsx`, the app icons (`app/icon.tsx`, `app/apple-icon.tsx`) and the iOS splash screens (`app/splash/[size]/route.tsx`). If you change the drawing, change it there and in the SVGs here together.

## Files

| File | Use |
|---|---|
| `pocketbook-symbol.svg` | The mark on its own, in Ink: 32 px and up |
| `pocketbook-symbol-small.svg` | Small-size cut, with a wider gap around the coin: favicons, 24 px and under |
| `pocketbook-horizontal.svg` | Mark and name side by side: headers, documents |
| `pocketbook-stacked.svg` | Mark above name: splash screens, square spaces |
| `pocketbook-wordmark.svg` | The name alone |
| `*-white.svg`, `*-mono-7fd1a8.svg` | For dark backgrounds: white, or Mint |
| `pocketbook-symbol-app-icon.svg`, `…-1024.png` | App icon: Ink mark on a Mint tile (store listings) |

## Colour

| Name | Hex | RGB | Role |
|---|---|---|---|
| Mint | `#7fd1a8` | 127 209 168 | The app's accent, and the icon tile |
| Ink | `#13201a` | 19 32 26 | The mark on light backgrounds |
| Night | `#0f1512` | 15 21 18 | Dark background (dark theme, splash) |

Ink on Mint has a contrast ratio of about 10:1. On dark backgrounds, use the mark in Mint or white; never Ink.

## Type

The name is set in **Fraunces** (wght 560, SOFT 50, opsz 72), the app's display face, then outlined so it never depends on an installed font. Fraunces is under the SIL Open Font License, which allows logo use. It was spaced by eye, without the font's kerning.

## Rules

- **Clear space:** keep at least the coin's diameter (about 18% of the mark's height) empty on every side.
- **Minimum size:** use the main mark down to 32 px, and the small cut below that, down to 16 px. Use the horizontal lockup at 24 px tall or more.
- **Don't** recolour the coin, add gradients, shadows or outlines, stretch or rotate the mark, put it on a busy photo, or rebuild the name in another font.
- **Trademark:** no clearance search has been done. Run one before using the logo commercially.
