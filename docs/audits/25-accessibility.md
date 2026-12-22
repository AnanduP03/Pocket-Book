# 25 · Accessibility audit (WCAG 2.2 AA)

Method: a DOM audit script run in the real app against 14 pages at phone width (390) and Home at desktop width (1280), in light and dark themes. Checks: unnamed controls, unlabeled inputs, duplicate ids, heading-level skips, targets under 24px, and text contrast computed from the rendered colours. Before trusting a clean result, it was checked against a deliberately broken probe (unnamed tiny button, faint text, bare input), and it caught all four. Then a focus-indicator sweep (every focusable element on 7 pages), a dialog sweep (name, focus trap, Esc, focus return), and live form-error checks.

## Results

| Check | Result |
|---|---|
| Contrast (light and dark, all text) | ✅ no failures |
| Accessible names (buttons, links, tabs, switches, options) | ✅ none missing |
| Form labels | ✅ every input labelled (some visually hidden via `sr-only`) |
| Duplicate ids, heading order | ✅ clean |
| Focus indicators | ✅ 154/154 elements show a ring or outline under `:focus-visible` |
| Dialog names and focus trap, Esc closes | ✅ all (Radix) |
| **Focus return after closing a dialog** | ❌ → ✅ fixed |
| **Errored fields marked invalid** | ❌ → ✅ fixed |
| **Target size (2.5.8, 24px)** | ❌ Bills group headers were 16px tall → ✅ fixed |
| Charts | ✅ Recharts charts carry an `sr-only` summary; long-view charts have a "Show as table" |
| Reduced motion | ✅ specific rules existed; added a catch-all |

## Fixes

1. **Focus returns to the opener when any dialog or sheet closes** (2.4.3 Focus Order). Radix only does this for a `Dialog.Trigger`; ours open from plain buttons and shortcuts, so closing one dropped focus on `<body>`. `lib/hooks/use-restore-focus.ts`, used by `components/ui/dialog.tsx` and `sheet.tsx`, records the focused element on open (with a fallback for content that autofocuses a field, where Radix skips the open event) and restores it on close. It respects a consumer's own `preventDefault`. Verified for notifications, search, profile, shortcuts help, quick log (desktop), a Spending row's edit sheet and a budget row.
2. **Form errors are tied to their field** (3.3.1, 4.1.2). `FormError` now sets `aria-invalid` and `aria-describedby` on the control in its `FormField`, so the error is read on focus, not only announced once. It is additive and undone when the error clears. That covers every form at once (several set neither). Verified on the new-bill form.
3. **Bills group headers** ("Paid · 7") have a 40px hit area, with no visual change.
4. **Reduced-motion catch-all** in `globals.css`.
5. Dialog shortcuts: single-letter keys no longer fire behind an open dialog (item 21).

## Not automated / worth a manual pass

- A real screen reader (VoiceOver on iOS, NVDA) end-to-end. The structure is right but phrasing is best judged by ear.
- 200% zoom and 320px reflow on long forms.
