# 27 · Visual consistency audit

Method: a computed-style census in the running app across 12 pages at 390px: page titles, buttons (height, radius, size), inputs, bordered containers, icon sizes. This was after the design-system pass (item 3, `docs/design-system.md`), so most of the drift had already been removed.

## Already consistent

- **Page titles:** 30px Fraunces on every page (shared `PageHeader`).
- **Cards and lists:** 16px radius, solid 1px border everywhere. Empty states are the only dashed boxes (now one component, item 26).
- **Inputs:** 44px tall, 8px radius, 16px text (no iOS zoom) on every form.
- **Primary/secondary buttons:** 40–44px, 8px radius, from `components/ui/button`. Pill buttons for header actions are 44px.
- **Icons:** lucide at 16px for controls and 14px inline. The 10–12px sizes are only inline delta arrows and chevrons in dense rows, which is deliberate.
- The 6px radius found on Insights is the segmented-control thumb (outer radius minus padding), which is correct.

## Fixed

1. **Selectable pills had drifted across five copies** (Bills filters, Spending filters ×2, the quick-add category pickers ×2). They differed in height (26px vs 36px), padding, resting background and selected style (accent/45 with a ring vs accent/30). Now one `Chip` / `chipClassName`, 36px, one selected look. Also fixes the 26px pills being cramped for touch.
2. **Home and Insights disagreed about "above usual".** Home's "Where it went" said a category was "running a little above your usual month" at +15%; Insights flagged only at +30% and ₹1,000. Now one rule, `isCategoryAboveUsual`, with the same history requirement, tested. Home's note links to Insights for the why. Verified: both now name Health.
3. **Empty and error states** (item 26): six hand-rolled empty boxes → `EmptyState`; new `ErrorState`.
4. Notifications, onboarding and search (items 20–23) were built only from existing tokens and components.

## Left as-is, on purpose

- The Bills status filter keeps its solid inverted style: it's a segmented "show me" choice, visibly different from tag filters.
- Charts use the series tokens from the theming work; no per-page colours remain.
