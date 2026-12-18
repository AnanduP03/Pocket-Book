/**
 * Keyset cursor for variable-expense lists sorted `{ date: -1, _id: -1 }`.
 * Encodes the last row's (date, _id) so the next page is "everything
 * strictly older than this row" — stable under inserts, unlike skip paging.
 *
 * Format: `<epochMs>_<24-hex id>` (URL-safe, opaque to clients).
 * Isomorphic (no server-only imports).
 */
export type VariableCursor = { date: Date; id: string };

const CURSOR_RE = /^(\d{1,15})_([0-9a-f]{24})$/i;

export function encodeVariableCursor(row: {
  date: Date;
  id: string;
}): string {
  return `${row.date.getTime()}_${row.id.toLowerCase()}`;
}

/** Parse a client-supplied cursor; returns null for anything malformed. */
export function decodeVariableCursor(raw: unknown): VariableCursor | null {
  if (typeof raw !== "string" || raw.length > 64) return null;
  const m = CURSOR_RE.exec(raw.trim());
  if (!m) return null;
  const ms = Number(m[1]);
  const date = new Date(ms);
  if (!Number.isFinite(ms) || Number.isNaN(date.getTime())) return null;
  return { date, id: (m[2] as string).toLowerCase() };
}
