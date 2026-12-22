# Financial calculation audit (backlog item 6)

Scope: every money figure, checked against the code and against a seeded
local database (13 bills, 173 spends, legacy payments without `cycleStart`).
Definitions of the Home figures are in `docs/metrics.md`.

## Single source of truth

| Figure | Engine | Used by |
|---|---|---|
| Fixed spend per month (paid, projected, arrears) | `features/fixed/lib/fixed-spend.ts` `fixedSpendForMonth` | Home hero, cash flow, Insights trajectory and category breakdown, **and now the Bills summary** |
| Bill status (paid / overdue / upcoming …) | `features/fixed/lib/billing.ts` `deriveStatus` | Bills list, Home overdue count, arrears |
| Month totals (income, fixed, variable, free) | `toMonthlyTotals` in `features/dashboard/queries.ts` | Home and Insights (they used to have two copies) |
| Category vs usual | `features/dashboard/lib/category-trend.ts` | Home "Where it went", Insights |
| Savings rate | `features/dashboard/lib/cash-flow.ts` | Home cash flow |

## Findings and fixes

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | High | **Overdue bills from an earlier month were counted in no month.** Past months count only actual payments, and the current month counted only renewals inside it. So a quarterly bill unpaid since October vanished from Free cash: on the seed data, Free cash read +₹7,580 while ₹8,000 was overdue. | `fixedSpendForMonth` adds `arrearsPaise` to the current month only. These are active bills whose current cycle began earlier and is overdue by `deriveStatus`, the same rule as the overdue count. Home now shows "Over by ₹420". Tests: `fixed-spend.test.ts` › arrears. |
| 2 | High | **Bills and Home disagreed on what was paid.** Bills summed payments by *paid date* in the UTC month. A payment made this month for last month's cycle counted as paying this month, so "Still to pay" read ₹1,447 while ₹2,247 of December cycles were unpaid. | `thisMonthSummary` is now a view over `fixedSpendForMonth` in the user's time zone. Bills loads payments with `listPaymentsAttributedToRange`. Totals now agree: ₹44,693 on both screens, and still-to-pay ₹10,247 = ₹10,198 past due + ₹49 upcoming. |
| 3 | Medium | Bills month window used `new Date()` (device or UTC clock), not the user's time zone. It flipped months at UTC midnight. | Takes `todayInTimeZone(timeZone)`. Test: "uses the month of the user's day". |
| 4 | Medium | "Usual" category spend averaged empty months from before the account had data. Newer users saw "running above usual" on nearly everything. | Only months with any spending count (`activeMonths`), matching the climate badge. Tests added. |
| 5 | Medium | Receivables were "overdue" from 05:30 IST *on* their due date: a calendar date was compared with the current instant. | Calendar-day comparison in the user's zone. Test: "not overdue on the due day itself". |
| 6 | Low | Progress percentages used `Math.round`: 99.6 % paid or saved read "100%". | `Math.floor` on Bills, goal cards, goal detail and the Home savings glance. |
| 7 | Low | Recent-spend "Today"/"Yesterday" used the app's default zone. The spend form's date-clear fallback was a raw `new Date()` (with a time of day). | Both use the user's day. |
| 8 | Low | Two copies of the month-totals mapping (Home and Insights). | One `toMonthlyTotals`. |

Checked and found correct:
- Integer-paise arithmetic everywhere, and the sweep split (`goal-shares.ts` gives the remainder to the last slot, so parts sum exactly).
- Month-end clamping, leap days and skipped cycles (existing `billing.test.ts`).
- Year rollover in the six-month windows and the forecast labels.
- Payments attributed to the cycle they settle (legacy rows derive the cycle from the paid date).
- Past months use actual paid amounts, so repricing never rewrites history.

## Historical data

No stored data was changed or migrated. Past months' figures are unchanged:
- Arrears only enter the month containing today.
- The Bills summary only covers the current month.
- The category "usual" changes a comparison, not any recorded amount.

## Open decisions (not changed: they would alter past months)

1. **Where a late payment for an old cycle lands.** Paying the October ₹8,000 in December attributes it to October, the cycle it settles. December's Promised drops by ₹8,000 and October's rises. This is how payments already worked; arrears now make it visible. The alternative (late payments count in the month paid) changes every past month that had late payments, and possibly a surplus that was already swept. That needs a product decision and a migration note.
2. **Mid-month income changes.** A month uses the income entry in force at month end. A raise on the 20th counts for the whole month.
3. **Currencies.** Sums ignore each row's `currency` field. This is safe while everything is the default currency, but rows in other currencies can arrive through the API, and changing the default currency mixes them. Handled in item 24 (multi-currency).
4. **Refunds, transfers, net worth.** The model has no accounts, no negative spends (`amountPaise` must be positive) and no transfers. Net worth isn't computed (the only stock tracked is savings). These come up again in item 8 (transactions).
