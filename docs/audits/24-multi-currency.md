# 24 · Multi-currency: audit, guard and design

Status: **audit plus guard shipped; full support designed, not built.** It needs a product decision (see "Open decisions").

## How currency works today

| Where | What it stores / does |
|---|---|
| `Settings.defaultCurrency` | One ISO code per user (INR default). Drives every `formatCurrency` call. |
| `VariableExpense.currency` | Stored per row (3 letters). The **only** money record that has one. |
| Fixed bills, payments, income, savings, receivables, budgets | No currency field; implicitly the user's currency. |
| Aggregation (Home, Insights, Budgets, Reports, API totals) | Sums `*Paise` integers directly. Never reads `currency`. |
| Precision | Integer minor units ("paise"), formatted by `Intl.NumberFormat`. JPY has 0 minor digits, BHD/KWD have 3, so "paise" = 1/100 is only right for 2-decimal currencies (see below). |

### Hazards found

1. **Rows are stamped with a currency the totals ignore.** The public API only accepted `"INR"` (and defaulted to it), so a USD user's API entries were stamped INR while the app shows them as USD. Nothing guarded the in-app actions or the internal schema, which accepted any 3-letter code, so a foreign row would be summed as local money. The local DB has 173/173 rows in INR, so nothing is wrong yet.
2. **Changing the currency silently relabels history.** Switching INR → USD turns "₹500" into "$500" everywhere, with no conversion and no warning.
3. **Minor-unit assumption.** Amount entry and display assume 2 decimal places. For JPY, ₹-style "500.00" input would store 50000 "sen" that don't exist.

## What shipped (the guard)

- `features/shared/currency.ts` → `currencyMismatch(entry, user)` (pure, tested).
- **Server actions** (`createVariableAction`, `updateVariableAction`) refuse a currency other than the user's, with a field-level VALIDATION error.
- **REST `POST /api/v1/variable`** (`lib/api/schemas.ts`): `currency` is optional and defaults to the user's Settings currency (it was hard-coded INR). Anything else returns `400 VALIDATION, field: currency`. The OpenAPI spec and developer docs say so. Verified end to end with a test token on a USD user: no currency → stored USD; `"INR"` → 400; `"usd"` → stored USD.
- **Settings → Currency** picker now states that it "changes the symbol and formatting only. Existing amounts are not converted."
- No data was changed. No migration.

The rule this enforces: **never add amounts in different currencies without a defined conversion.** The guard makes the invariant true by construction until conversion exists.

## Design for full support (when you want it)

**Data model (additive, no rewrite of history):**
- Each money record gets `currency` (default: the user's currency at write time). Backfill is a one-off `$set` where the field is missing, using the *current* `defaultCurrency`. It is reversible with `$unset` on the same filter. It is safe because today every row is implicitly in that currency.
- `fx_rates`: `{ date (UTC midnight), base, quote, rate (decimal string), source }`, unique `{base, quote, date}`. Store as a decimal string or a scaled integer (rate × 10⁸), never a float.
- Keep the **original amount and currency** on the row forever. Converted values are computed, never stored over the original.

**Conversion rule (one, documented):** convert each row at the rate **on its own date** (historical rate) into the display currency. This makes past months stable: a report for March 2026 shows the same number next year. The alternative, "today's rate for everything", makes history drift with the market, which breaks "never silently change historical financial data". If a rate for that date is missing, use the nearest earlier date and mark the total "approx." in the UI.

**Aggregation:** every `sum(amountPaise)` becomes `sum(convert(row, displayCurrency))`, done in the pure view-model layer (already where totals live). Totals mixing currencies show a small "converted at historical rates" note with a link to the rates used.

**Precision:** replace the fixed 1/100 assumption with `minorDigits(currency)` from `Intl.NumberFormat(…).resolvedOptions().maximumFractionDigits`. That is needed in amount parsing (`parseAmountToMinor`), formatting and the API docs. The field name `amountPaise` would become a misnomer. Keep it for compatibility and document it as "minor units".

**Rates source: evaluated, not added.**

| Option | Cost | Reliability | Notes |
|---|---|---|---|
| Manual rates entered by the user | free | as good as the user | Simplest; fine for a few trips a year |
| ECB reference rates (daily XML) | free, no key | high, ~30 currencies, EUR base, business days only | Good default; cache daily via cron |
| Open Exchange Rates / Fixer | free tiers limited (≈1k req/mo), paid ≈ $10–$50/mo | high | Adds a vendor and a key |

Recommendation: start with **manual rates plus an optional daily ECB import** (cached in `fx_rates`), so the app never depends on a live call at render time.

## Open decisions

1. Is multi-currency needed, or is "one currency per user, clearly labelled" enough? The guard covers the latter fully.
2. If needed: per-row currency on spends only (travel), or on bills and income too?
3. Historical-rate conversion (stable history, recommended) or today's rate?
