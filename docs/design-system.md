# Pocketbook design system

Calm, dense and legible. The brand is a muted green on warm neutrals, a serif
display face for titles and headline figures, and a sans for everything else.
Surfaces are flat: borders mark structure, and shadows only mean "floating".

Use the tokens and components below. Avoid raw hex values, ad-hoc radii,
arbitrary letter-spacing, and `dark:` variants.

## Colour

Colour lives in `app/theme.css`. Every pairing is AA-checked by
`lib/theme/themes.test.ts`, so new pairs must be added to `THEME_PAIRINGS` in
`lib/theme/themes.ts`.

| Token | Use |
|---|---|
| `--bg` | Page background |
| `--surface` | Cards, sheets, dialogs |
| `--surface-2` | Wells, hover fill, secondary button, icon tiles |
| `--text` / `--muted` | Body text / secondary text (both ≥4.5:1 on every surface) |
| `--border` | Hairlines between and around surfaces (decorative) |
| `--control-border` | Edges that identify a control: inputs, outline buttons, checkboxes (≥3:1) |
| `--ring` | Focus ring |
| `--accent`, `--success`, `--warning`, `--danger` | Fills (with `--on-*` text) and tints (`/20`–`/40` with `--text`) |
| `--*-text` | Coloured text on a surface (links, statuses) |
| `--series-*` | Charts: fixed, variable, free |
| `--surface-raised` | The selected segment of a `SegmentedControl`, lifted off its `--surface-2` track |
| `--on-category` | Icon ink on a category's pastel fill (`CategoryIcon`) |

## Typography

| Role | Classes |
|---|---|
| Page title | `font-display text-3xl sm:text-4xl tracking-tight` (`PageHeader`, `NavHeader`) |
| Headline figure | `font-display text-4xl`–`5xl pb-num tracking-tight` |
| Card title | `CardTitle` (`text-lg font-semibold tracking-tight`) |
| Body / row title | `text-sm` (`font-medium` for row titles) |
| Secondary line | `text-xs text-(--muted)` |
| Eyebrow (group label) | `eyebrow text-(--muted)`, or `SectionLabel`. Settings and Categories use sentence-case group titles instead (`SettingsGroupTitle`, section headings in `font-display`); prefer those for new screens |
| Floor | `text-caption` (12px). Nothing smaller. |

Amounts always use `pb-num` (tabular figures). Formatting goes through
`lib/format/money.ts`.

## Spacing and layout

- Page: `flex flex-col gap-6` (`gap-5` on dense lists), and `pb-20` where the tab bar overlaps.
- Within a section: `gap-3`. Within a row: `gap-3`, with icon-to-label `gap-2`.
- Card padding: `Card` `default` (`p-4 sm:p-6`) for content, `lg` for dashboard tiles, and `none` for divided lists.
- Lists: one `Card padding="none"` with `divide-y divide-(--border)` rows, `min-h-14`, `px-4 py-2.5`. Avoid a separate bordered box per row.
- Touch targets: 44px on phones (`Button` sizes already do this).

## Shape and elevation

| Token | Utility | Use |
|---|---|---|
| `--radius-card` 16px | `rounded-card` / `rounded-t-card` | Cards, sheets, dialogs, list groups |
| `--radius-tile` 10px | `rounded-tile` | Icon and date tiles inside rows |
| `--radius-input` 8px | `rounded-input` | Inputs, buttons, selects, segments |
| `--radius-xs` 4px | `rounded-xs` | Checkboxes, `kbd` |
| (none) | `rounded-full` | Chips, pills, avatars, FABs |
| `--shadow-raised` | `shadow-raised` | A control lifted off its track |
| `--shadow-sheet` | `shadow-sheet` | Sheets, menus, tooltips, FAB |

Cards don't get shadows. Don't use gradients or blur on surfaces.

## Actions

`components/ui/button.tsx`:

- **Primary** (`variant="primary"`): the one main action in a region (Log expense, New bill, Deposit).
- **Secondary** (`variant="outline"`): alternatives and row-level actions (Review, Cover, Withdraw).
- **Tertiary** (`variant="ghost"`): icon buttons, menu triggers, low-stakes actions (Undo, Delete in a row).
- `variant="secondary"` is a filled neutral, for toggles. `variant="danger"` is only for the confirm step of a destructive action.
- Links that act as buttons use `<Button asChild><Link/></Button>`, not a copy of the classes.

States, all built into the components:
- **Hover**: one step of fill (`surface-2`, or the accent at 85 %).
- **Focus**: `ring-2 ring-(--ring)` plus a 2px offset on `--bg`.
- **Active**: `scale-[0.97]`.
- **Disabled**: 50 % opacity with no pointer events. Pair it with a label that says why (e.g. "Enter an amount").

## Cards, forms, dialogs

- Cards: `Card`, `CardHeader`, `CardTitle`, `CardDescription`.
- Forms: `FormField` (label, control, hint, `InlineError`), `Input`, `Select`, `SegmentedControl`, `Switch`. Errors appear inline under the field and are announced.
- Overlays:
  - `Sheet`: a bottom sheet on phones, side or centre on desktop. Use it for create/edit.
  - `Dialog`: confirmations.
  - `DropdownMenu`: overflow (⋮) actions.

## Icons

Lucide, stroke icons only, always `aria-hidden` with a text label or `aria-label` on the control.

| Size | Use |
|---|---|
| `h-4 w-4` (16) | Default: in buttons, rows, inputs |
| `h-3.5 w-3.5` (14) | Inside small (`size="sm"`) buttons and inline links |
| `h-[18px] w-[18px]` / `h-5 w-5` | Inside 36–40px tiles; tab bar |
| `h-3 w-3` (12) | Inline with an eyebrow only |

## States

Every data surface has four states. Use the shared pieces; don't hand-roll dashed boxes.

| State | Use | Rules |
|---|---|---|
| **Empty** | `components/ui/empty-state.tsx` → `<EmptyState title description action icon size>` | Say what the place is for, in the user's words, and offer the next step (Add a bill, Log an expense). A *filtered* empty list says "Nothing matches" and offers **Clear filters**; never tell a new user "nothing matches those filters". `size="sm"` inside cards and sheets. |
| **Loading** | Route `loading.tsx` skeletons (`components/ui/skeleton.tsx`) shaped like the real page; `useQuery` with `placeholderData: keepPreviousData` when refetching | Keep the last good data on screen while refetching, with a quiet "updating…". Never flash unrelated data (e.g. the unfiltered page under new filters). |
| **Error** | Route level: `app/(app)/error.tsx`. Inline: `components/ui/error-state.tsx` → `<ErrorState onRetry>` | Plain words, "nothing you've saved is affected", a Retry. `role="alert"`. Never show raw error text (console only). Mutations: inline error or `toast.error`, and **never a success toast when the write failed**. |
| **Success** | `toast.success` / `toast(…, {action: Undo})` | Brief; offer Undo for destructive or easy-to-mistake actions. Don't interrupt (no dialogs for success). |

## Categories

- A category's identity is its tile: `CategoryIcon` fills with the category's pastel and draws the icon in `--on-category`. Never draw the icon in the pastel itself: it disappears on light surfaces.
- New categories start on the least-used palette colour (`leastUsedColor`) and take an icon from their name (`suggestIcon`) until the user picks one.
- Share bars use the pastel at the same hue, deepened per theme (`--category-bar-lift`, `--category-bar-chroma` in `app/globals.css`).

## Chips

`components/ui/chip.tsx` → `<Chip selected>` or `chipClassName(selected)` for selectable pills (filters, category pickers). Always 36px tall, `text-xs`, accent-tinted when selected. Multi-select uses `aria-pressed`; single-select groups use `role="radio"` + `aria-checked`. The Bills status filter (solid, inverted) is the one deliberate exception: it's a segmented choice, not a tag.
