/**
 * Remove items by id from a cached query value, whatever its shape:
 * a plain array of `{id}`, a page `{ items, total }`, or an infinite query
 * `{ pages: [...] }`. Returns the same reference when nothing changed, so
 * callers can skip untouched cache entries.
 */
export function removeIdsFromData(data: unknown, ids: ReadonlySet<string>): unknown {
  if (Array.isArray(data)) {
    if (!data.some((x) => isIdIn(x, ids))) return data;
    return data.filter((x) => !isIdIn(x, ids));
  }
  if (data && typeof data === "object") {
    const d = data as Record<string, unknown>;
    if (Array.isArray(d.pages)) {
      const pages = d.pages.map((p) => removeIdsFromData(p, ids));
      return pages.every((p, i) => p === (d.pages as unknown[])[i])
        ? data
        : { ...d, pages };
    }
    if (Array.isArray(d.items)) {
      const items = d.items as unknown[];
      const next = items.filter((x) => !isIdIn(x, ids));
      if (next.length === items.length) return data;
      const removed = items.length - next.length;
      return {
        ...d,
        items: next,
        ...(typeof d.total === "number"
          ? { total: Math.max(0, d.total - removed) }
          : {}),
      };
    }
  }
  return data;
}

function isIdIn(x: unknown, ids: ReadonlySet<string>): boolean {
  return (
    !!x &&
    typeof x === "object" &&
    typeof (x as { id?: unknown }).id === "string" &&
    ids.has((x as { id: string }).id)
  );
}
