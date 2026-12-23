/**
 * How each category was last paid (a card id, or "none" for UPI / cash),
 * kept on this device so the next log of that category starts there.
 */
export const CARD_BY_CATEGORY_KEY = "pocketbook:card-by-category";
export const NO_CARD = "none";

export function parseCardMemory(raw: string | null): Record<string, string> {
  if (!raw) return {};
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === "string")) as Record<string, string>;
  } catch {
    return {};
  }
}

/** The remembered card for a category, if it's still one of `cardIds`. */
export function rememberedCard(memory: Record<string, string>, categoryId: string, cardIds: readonly string[]): string | null {
  const id = memory[categoryId];
  return id && id !== NO_CARD && cardIds.includes(id) ? id : null;
}
