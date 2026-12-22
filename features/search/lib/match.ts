/**
 * Matching for global search. Pure and isomorphic (the client ranks its
 * static page shortcuts with the same rules the server uses for records).
 */

const norm = (s: string) =>
  s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();

/**
 * How well `text` matches `query`: 3 = whole-text prefix, 2 = a word
 * starts with it, 1 = appears anywhere, 0 = no match. Every word of a
 * multi-word query must appear (score = the weakest word's score).
 */
export function matchScore(text: string | null | undefined, query: string): number {
  if (!text) return 0;
  const t = norm(text);
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;
  let min = 3;
  for (const w of words) {
    let s = 0;
    if (t.startsWith(w)) s = 3;
    else if (new RegExp(`(^|[^\\p{L}\\p{N}])${escape(w)}`, "u").test(t)) s = 2;
    else if (t.includes(w)) s = 1;
    if (s === 0) return 0;
    min = Math.min(min, s);
  }
  return min;
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * "240", "₹1,250", "1250.50", "rs 99" → paise; anything else → null.
 * Lets a search for an amount find the spend with exactly that amount.
 */
export function parseAmountQuery(q: string): number | null {
  const cleaned = q.trim().replace(/^(₹|rs\.?|inr)\s*/i, "").replace(/,/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(cleaned)) return null;
  const paise = Math.round(Number(cleaned) * 100);
  return paise > 0 ? paise : null;
}

/** Keep the best `limit` items by score (stable for ties), dropping misses. */
export function topMatches<T>(
  items: T[],
  query: string,
  fields: (item: T) => (string | null | undefined)[],
  limit: number,
): T[] {
  return items
    .map((item, i) => ({ item, i, s: Math.max(0, ...fields(item).map((f) => matchScore(f, query))) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.item);
}
