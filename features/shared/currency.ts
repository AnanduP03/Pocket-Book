/**
 * Pocketbook is single-currency per user: every total adds `*Paise` values
 * directly, so a row in another currency would be summed as if it were the
 * user's own (₹100 + $100 = "₹200"). Until conversion exists (see
 * docs/audits/24-multi-currency.md), entries must use the user's currency.
 * Pure and isomorphic.
 */
export function currencyMismatch(
  entryCurrency: string | undefined,
  userCurrency: string,
): string | null {
  if (entryCurrency === undefined) return null;
  const a = entryCurrency.trim().toUpperCase();
  const b = userCurrency.trim().toUpperCase();
  if (a === b) return null;
  return `Only ${b} is supported for now (your currency in Settings). Amounts in ${a} can't be added to ${b} totals without a conversion.`;
}
