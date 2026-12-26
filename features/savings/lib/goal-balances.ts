/**
 * Balances per live goal. Money whose goal was deleted counts as being in no
 * goal (the `null` key), which is what the delete prompt promises; the
 * entries themselves are left as they were recorded.
 */
export function foldDeletedGoals(
  totals: Iterable<readonly [string | null, number]>,
  liveGoalIds: readonly string[],
): Map<string | null, number> {
  const live = new Set(liveGoalIds);
  const out = new Map<string | null, number>();
  for (const [goalId, paise] of totals) {
    const key = goalId !== null && live.has(goalId) ? goalId : null;
    out.set(key, (out.get(key) ?? 0) + paise);
  }
  return out;
}
