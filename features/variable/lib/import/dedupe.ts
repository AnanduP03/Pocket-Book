/**
 * Duplicate handling for screenshot imports. Pure, so every rule is tested.
 *
 * 1. Import ids: a row's id comes from its date, amount, payee and its
 *    position among identical rows in the same screenshot. Importing the
 *    same screenshot twice gives the same ids, and the server skips ids it
 *    already has (the variable expenses' unique clientId).
 * 2. Overlap: two screenshots that share rows (scrolling) are merged: a row
 *    seen in both is kept once.
 * 3. Already logged: a row matching an existing expense on amount, within a
 *    day, preferring the same day and a similar note, is marked a duplicate.
 *    Each existing expense can explain only one row.
 */

import { tokenizeNote } from "@/features/variable/lib/predict-category";

export type ImportCandidate = {
  /** Which screenshot it came from (for overlap merging). */
  image: number;
  date: string | null;
  amountPaise: number | null;
  payee: string | null;
};

export type ExistingExpense = {
  id: string;
  date: string; // YYYY-MM-DD
  amountPaise: number;
  note: string | null;
  clientId: string | null;
};

export type MatchResult =
  | { kind: "new" }
  | { kind: "imported"; existingId: string }
  | { kind: "duplicate"; existingId: string };

/** FNV-1a 64-bit, hex. Not security-relevant: a stable short id. */
export function fnv1a64(input: string): string {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const bytes = new TextEncoder().encode(input);
  for (const b of bytes) {
    h ^= BigInt(b);
    h = (h * prime) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, "0");
}

export function normalizePayee(payee: string | null): string {
  return (payee ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Word overlap of two names, 0..1 (Jaccard on note-style tokens). */
export function nameSimilarity(a: string | null, b: string | null): number {
  const ta = new Set(tokenizeNote(a));
  const tb = new Set(tokenizeNote(b));
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / (ta.size + tb.size - inter);
}

const keyOf = (c: ImportCandidate) =>
  `${c.date ?? "?"}|${c.amountPaise ?? "?"}|${normalizePayee(c.payee)}`;

/**
 * Give each candidate an import id, and say which ones repeat a row from an
 * earlier screenshot in the same batch (`sameAs` = index of the kept row).
 */
export function assignImportIds(
  candidates: readonly ImportCandidate[],
): { id: string; sameAs: number | null }[] {
  const seenInImage = new Map<string, number>();
  const ids = candidates.map((c) => {
    const k = `${c.image}#${keyOf(c)}`;
    const n = seenInImage.get(k) ?? 0;
    seenInImage.set(k, n + 1);
    return `imp:${fnv1a64(`${keyOf(c)}#${n}`)}`;
  });

  // A kept row can explain at most one row of each later screenshot.
  const used = new Set<string>();
  const claim = (j: number, image: number) => used.add(`${j}>${image}`);
  const free = (j: number, image: number) => !used.has(`${j}>${image}`);

  return candidates.map((c, i) => {
    // Exact repeat from an earlier screenshot: same id.
    const exact = ids.findIndex(
      (id, j) => j < i && id === ids[i] && candidates[j]!.image !== c.image && free(j, c.image),
    );
    if (exact >= 0) {
      claim(exact, c.image);
      return { id: ids[i]!, sameAs: exact };
    }
    // OCR read the name a little differently in the other screenshot.
    const fuzzy = candidates.findIndex(
      (o, j) =>
        j < i &&
        o.image !== c.image &&
        free(j, c.image) &&
        o.date !== null &&
        o.date === c.date &&
        o.amountPaise !== null &&
        o.amountPaise === c.amountPaise &&
        nameSimilarity(o.payee, c.payee) >= 0.5,
    );
    if (fuzzy >= 0) claim(fuzzy, c.image);
    return { id: ids[i]!, sameAs: fuzzy >= 0 ? fuzzy : null };
  });
}

const dayDiff = (a: string, b: string) =>
  Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000;

/**
 * Compare candidates (with their import ids) against what's already logged.
 * Rows without a date or amount are always "new" (the user must fix them).
 */
export function matchExisting(
  rows: readonly { id: string; date: string | null; amountPaise: number | null; payee: string | null }[],
  existing: readonly ExistingExpense[],
): MatchResult[] {
  const byClientId = new Map(
    existing.filter((e) => e.clientId).map((e) => [e.clientId!, e.id]),
  );
  const claimed = new Set<string>();
  const results: MatchResult[] = rows.map(() => ({ kind: "new" }));

  rows.forEach((r, i) => {
    const prior = byClientId.get(r.id);
    if (prior) {
      results[i] = { kind: "imported", existingId: prior };
      claimed.add(prior);
    }
  });

  // Score every plausible pair, then claim best-first so an exact-day,
  // same-name match wins over a neighbouring-day one.
  const pairs: { i: number; e: ExistingExpense; score: number }[] = [];
  rows.forEach((r, i) => {
    if (results[i]!.kind !== "new" || !r.date || r.amountPaise === null) return;
    for (const e of existing) {
      if (e.amountPaise !== r.amountPaise) continue;
      const d = dayDiff(e.date, r.date);
      if (d > 1) continue;
      const score = (d === 0 ? 2 : 1) + 2 * nameSimilarity(e.note, r.payee);
      pairs.push({ i, e, score });
    }
  });
  pairs.sort((a, b) => b.score - a.score);
  for (const { i, e } of pairs) {
    if (results[i]!.kind !== "new" || claimed.has(e.id)) continue;
    results[i] = { kind: "duplicate", existingId: e.id };
    claimed.add(e.id);
  }
  return results;
}
