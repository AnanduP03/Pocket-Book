# Home metrics: definitions

Every figure on Home is computed in `features/dashboard/queries.ts`
(`fetchHomeSummary`) from pure helpers. Money is integer paise; "this month"
is the user's calendar month in their time zone.

| Figure | Calculation | Source |
|---|---|---|
| **Income** | The income entry in force at month end (`incomeAsOf`). | `Income` |
| **Promised** | This month's bill cycles for active bills (paid at the amount actually paid, unpaid at today's price; skipped cycles excluded), plus **arrears**: overdue cycles that began in an earlier month and are still unpaid. Same engine as the Bills summary. | `fixedSpendForMonth` |
| **Spent** | Sum of variable expenses dated this month. | `VariableExpense` |
| **Free cash** | Income − Promised − Spent. Negative means "Over". | hero, `homeHero` |
| **Safe to spend a day** | Free cash ÷ days left (today included). Hidden when Free cash ≤ 0. | `homeHero` |
| **Today** | Variable expenses dated today, compared with Safe to spend. | `sumVariableInRange` |
| **Overdue bills** | Count and sum of bills whose derived status is `overdue`: one current cycle each, as Bills lists them. | `deriveStatus` |
| **Short by month end** | −(Income − Promised − Spent × days in month ÷ days elapsed). Shown when negative. | `projectedFreeCash` |
| **Kept this month** | Projected month-end Free cash ÷ Income (savings rate). | `cashFlowModel` |
| **Last month / 6-month avg** | Each full month's Free cash ÷ Income. Months without income are skipped. | `cashFlowModel` |
| **Cash-flow bars** | Free cash per month; the current month is shown so far (faded). | `toMonthlyTotals` |
| **Savings** | Sum of all savings entries (deposits +, withdrawals −). | `getSavingsBalance` |

Reconciliation: Promised + Spent + Free = Income. The hero prints this line.

Not on Home, by design:
- **Net worth**: Pocketbook doesn't track accounts or assets, only flows and the savings pot.
- **Budgets**: per-category budgets arrive with backlog item 9.

The savings rate counts SIPs and other investments set up as bills as
*Promised*, so it measures unassigned money, not total wealth growth.
