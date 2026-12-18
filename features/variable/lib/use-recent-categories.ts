"use client";

import { useCallback } from "react";
import { useLocalStorageStrings } from "@/lib/hooks/use-local-storage";

const RECENT_KEY = "pocketbook:recent-variable-categories";
const MAX = 10;

/**
 * Tracks the most-recently-used variable category IDs in localStorage so
 * the picker can surface "your usual" first. Pure client state — there's
 * no value in syncing this across devices, and writing it locally avoids
 * a server round-trip on every quick log.
 *
 * Usage:
 *   const { recent, recordUse } = useRecentCategories();
 *   // After a successful log: recordUse(categoryId);
 *   // To order picker: sort categories by recent.indexOf(c.id) ascending,
 *   //   falling back to original index for unseen categories.
 */
export function useRecentCategories(): {
  recent: string[];
  recordUse: (categoryId: string) => void;
} {
  const [recent, setRecent] = useLocalStorageStrings(RECENT_KEY);

  const recordUse = useCallback(
    (categoryId: string) => {
      setRecent(
        [categoryId, ...recent.filter((id) => id !== categoryId)].slice(0, MAX),
      );
    },
    [recent, setRecent],
  );

  return { recent, recordUse };
}

/**
 * Sort categories so the recently-used ones come first, original order
 * preserved for the rest. Pure helper, easy to test.
 */
export function rankByRecent<T extends { id: string }>(
  categories: T[],
  recent: string[],
): T[] {
  if (recent.length === 0) return categories;
  const recentIndex = new Map<string, number>();
  recent.forEach((id, i) => recentIndex.set(id, i));
  return [...categories].sort((a, b) => {
    const ai = recentIndex.has(a.id)
      ? recentIndex.get(a.id)!
      : Number.POSITIVE_INFINITY;
    const bi = recentIndex.has(b.id)
      ? recentIndex.get(b.id)!
      : Number.POSITIVE_INFINITY;
    if (ai === bi) return 0;
    return ai - bi;
  });
}
