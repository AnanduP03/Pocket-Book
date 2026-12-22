# UX review: interface and navigation (E1)

Reviewed on 22 Dec 2026 in the running app: a local dev server with a throwaway database seeded by `db/seed-test.ts` (13 bills, 173 spends, 21 savings entries). Every screen was checked at desktop width (1470 px) and phone width (390 px), in the dark theme. Ranked by likely impact on the people using the app, not by effort to fix.

Each finding: **problem**, then *why it matters*, then the **fix**.

---

## Critical: the numbers don't agree with each other

### 1. Three screens give three different answers to "what do I still owe?"
**Problem.** Home says "4 overdue bills · ₹2,247 this month". Bills says "Still to pay in December ₹1,447". The four rows under Bills → "Due now" add up to ₹10,198 (one of them is an ₹8,000 insurance premium, 68 days late). In code, the Home card puts `remainingFixedPaise` (everything left this month, including bills not due yet) under a headline about *overdue* bills (`ActionInboxCard.tsx:157`).
*Why it matters.* A finance app lives on trust. When two screens disagree about money owed, people stop believing either one, and the real exposure (₹8,000 overdue from an earlier cycle) is hidden.
**Fix.** Give each figure one definition and label exactly what it covers: "4 overdue · ₹10,198" (every unpaid past-due cycle) and "₹1,447 left to pay this month". Use the same function for both screens. The calculation itself goes to prompt 6 (financial audit).

### 2. A positive "Free cash" sits next to a "₹899 projected shortfall" with no explanation
**Problem.** The hero shows Free cash ₹7,580, a "Tight" badge, and directly below it "₹899 projected shortfall · Savings can cover it".
*Why it matters.* Read together, these contradict each other. The shortfall is a projection at today's pace, but nothing says so, and "Cover" offers to move savings money based on it.
**Fix.** Say what it is: "At today's pace you'll be ₹899 short by 31 Dec". Put it with the hero (it's a projection of the same number), not in the to-do list.

### 3. The trajectory chart drops every line to ₹0 for future months
**Problem.** On Insights → Trajectory, the Fixed, Variable and Income lines all fall to ₹0 at Jan–Mar 2027. The forecast band is drawn separately, above the collapsed lines. December, which is only 22 days in, is drawn as a full month.
*Why it matters.* It reads as "spending and income collapse next month". It's a misleading chart, and the forecast it's meant to show is the least visible thing on it.
**Fix.** End the actual series at the current month, mark that month as partial, and draw only the forecast (line plus band) for future months.

### 4. The "Today" meter doesn't say when you're over
**Problem.** "₹7,117 of ₹758 safe" with a full orange bar. Today's spending is nine times the safe amount.
*Why it matters.* The one comparison the meter exists for is buried in an awkward phrase, and "full bar" looks the same at 101% and at 900%.
**Fix.** When over: "₹6,359 over today's safe amount" in the warning colour, with the bar in its over state. When under: "₹X left to spend today".

---

## High: navigation and wayfinding

### 5. Insights, Categories and Settings are hard to reach on a phone
**Problem.** The phone tab bar has Home, Bills, +, Spending, Money. Insights isn't in it, or in the profile sheet; the only way in is the "Insights ›" link inside the "Where it went" card on Home. The profile button that opens Categories and Settings appears only on Home and Money, not on Bills or Spending.
*Why it matters.* Features people can't find don't exist for them, and the two sets of navigation (desktop sidebar vs phone) teach different mental models.
**Fix.** Add Insights to the Money hub, which is where analysis of money already lives. Show the profile button in the header of every top-level page.

### 6. Two "+" buttons on Bills do different things
**Problem.** On Bills, the round "+" in the header adds a bill; the "+" in the tab bar (on desktop, the floating button) logs a spend. They look the same.
*Why it matters.* A primary action that's ambiguous causes wrong entries, such as a recurring bill logged as a one-off spend.
**Fix.** Give the header button a text label ("New bill"), as Income ("New entry") and Categories ("New category") already do. Keep the bare "+" for quick log only.

### 7. Back navigation is inconsistent
**Problem.** Insights has a "‹ Home" back link. Income and Savings, which you reach from Money, have none; on desktop the sidebar highlights Money, but there's no way back to it on the page.
*Why it matters.* Every sub-page should answer "where am I, and how do I go up?" in the same way.
**Fix.** Use the existing `NavHeader` back link on every page reached from a hub (Income, Savings, Owed to you, settings sub-pages).

### 8. Signing in lands on Spending, not Home
**Problem.** `DEFAULT_RETURN_TO` is `/variable`.
*Why it matters.* The app's headline (Free cash) lives on Home. Landing on a list of transactions makes the first impression "a spending log".
**Fix.** Default to `/dashboard`.

---

## High: interaction friction

### 9. Every spend row shows permanent Edit and Delete icons
**Problem.** On phone, the two icons take about a third of each row, Delete sits right next to Edit, and only three rows fit on screen.
*Why it matters.* There's lots of visual noise, a destructive action one mis-tap away, and you can't skim the list.
**Fix.** Tap the row to edit; move Delete into the edit sheet (deletes already show an undo toast). Tighten the row so 5–6 fit on a phone screen.

### 10. Bills counts and labels disagree within one screen
**Problem.** The header says "4 unpaid · 7 paid · 1 ended"; the chips say "Unpaid 5 · Paid 7 · Ended 1"; the sections say "Due now · 4", "Upcoming · 1", "Paused · 1".
*Why it matters.* Same page, three counts, and "Ended" means something else in the chips than in the sections.
**Fix.** Derive the header line and the chips from the same grouping, and use one word per state.

### 11. Badges with no reference point
**Problem.** Spending shows "↑ +₹367" with no comparison. On Insights, every category shows a "+₹…" chip in the warning colour.
*Why it matters.* A delta without "compared with what" is noise, and if everything is orange, nothing is.
**Fix.** Say the comparison ("₹367 more than this time last month"), and give the badge an accessible label. Use the warning colour only above a threshold (for example, more than 20% above usual).

### 12. Quick log hides its own category chips on shorter phones
**Problem.** In the quick-log sheet, the category chips are cut off behind the number pad at 760 px height, and would be worse on an iPhone SE (667 px). The disabled "Log expense" button looks almost the same as the enabled one.
*Why it matters.* This is the app's most-used flow, and picking a category is required.
**Fix.** Let the area above the number pad scroll or shrink, never overlap. Make the disabled state clearly different.

---

## Medium: feedback, copy and visual consistency

### 13. Toast secondary text is nearly invisible, and toasts cover content
**Problem.** The "1 auto-debit marked paid" toast's description ("Use ⋮ → Mark unpaid…") is very low contrast. On desktop the toast sits over the floating button and page content.
**Fix.** Style toast descriptions with `--muted`, and offset toasts clear of the floating button.

### 14. Mixed button shapes side by side
**Problem.** In "Needs you", "Review →" is a pill and "Cover" is a rounded rectangle.
**Fix.** One secondary-button style (handled with the design system, prompt 2).

### 15. Phone-only copy on desktop, and vice versa
**Problem.** "Tap a day to see what was spent" on desktop. "Tap + to add one, or press N" on a phone, which has no N key.
**Fix.** Device-neutral wording ("Select a day…"), or show the keyboard hint only on pointer devices.

### 16. Bill metadata is cut off on phones
**Problem.** "68 days late · quart…", "9 days late · every 28…".
**Fix.** Shorter frequency labels ("Quarterly", "Every 28 days" → "28-day"), and let the line wrap instead of truncating.

### 17. Savings goals summary doesn't match the balance
**Problem.** "3 goals · ₹60,300 of ₹20,00,000 saved", while the balance is ₹72,300.
**Fix.** Show the gap: "₹12,000 not assigned to a goal".

---

## What already works well (keep)
- A single hero number with its parts (Promised / Spent / Free) and a three-part bar.
- Undo toasts for deletes on Bills, Income and Savings.
- The quick-log number pad, presets and "Today / Yesterday" chips.
- The empty state for no income ("What's free this month?"), with a clear next step.
- The paid vs scheduled distinction in the spending calendar.

---

## Implemented (backlog item 1)

| # | Finding | Change |
|---|---|---|
| 1 | Overdue card showed this month's remaining total | New `overdueFixedPaise` (sum of overdue bills) in `features/dashboard/queries.ts`. The card now reads "₹10,198 past due", matching the Bills "Due now" rows. |
| 2 | Shortfall next to positive Free cash | "₹899 short by month end · At today's pace". |
| 3 | Trajectory fell to ₹0 for future months | Future actuals are `null`, so the lines stop at the current month. The current month is labelled "so far". |
| 4 | "₹7,117 of ₹758 safe" | "Today · ₹7,117 spent … ₹6,359 over". The caption states the safe daily amount. |
| 5 | Insights and profile hard to reach on phone | Insights link on the Money hub. The profile button is on Bills and Spending too. |
| 6 | Two "+" on Bills | Labelled "New bill" button. |
| 7 | Inconsistent back links | Income, Savings and Owed-to-you have "‹ Money". |
| 8 | Sign-in landed on Spending | Default return is `/dashboard` (with tests for `safeReturnTo`). |
| 9 | Permanent edit/delete icons on spends | Tapping the row edits; one muted (undoable) delete. Rows are grouped per day in one card. |
| 10 | Bills counts and labels disagreed | One source for the header, chips and sections (`settledLabel`). |
| 11 | Unexplained delta badges | The comparison period is shown on the pill. The Insights colour applies only at ≥20 %. |
| 12 | Quick-log chips clipped; weak disabled state | Categories sit above presets on one scrolling row. Rows no longer squash. The button reads "Enter an amount". |
| 13 | Toast description unreadable; covered the FAB | Description uses `--muted`. Desktop toasts are offset above the FAB. |
| 14 | Mixed button shapes | Review uses the shared `Button` (as Cover does). |
| 15 | Tap/press copy | Device-neutral wording. |
| 16 | Due label truncated | The due label never truncates; only the frequency does. |
| 17 | Goals vs balance unexplained | "₹X in goals · ₹Y not in a goal" under the Savings balance. |

Also: `PageHeader` keeps its action on the title row at phone widths.

Left for later items:
- Bills "Still to pay" leaves out overdue cycles from earlier months (₹1,447 vs ₹10,198 due now). This is a calculation question for item 6.
