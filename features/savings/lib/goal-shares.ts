import type { PlainNamedSavingsGoal } from "@/db/repositories/settings";

/**
 * Sweep-share math for savings goals. Shares must sum to ~100% (the sweep
 * split and the on-disk schema both rely on it), so whenever one goal's share
 * changes — or a goal is added or removed — the others are rebalanced
 * proportionally to keep the total at 100. Editing surfaces only ever touch one
 * goal at a time; these helpers keep the whole set consistent behind the scenes.
 */

export type GoalLike = PlainNamedSavingsGoal;

function clampShare(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, n));
}

/**
 * Distribute `amount` across `count` slots as evenly as possible, giving any
 * rounding remainder to the last slot so the parts sum exactly to `amount`.
 */
function evenSplit(amount: number, count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor(amount / count);
  const out = Array.from({ length: count }, () => base);
  out[count - 1] = amount - base * (count - 1);
  return out;
}

/**
 * Set `goals[editIndex].sharePct` to `nextShare` and rebalance every other
 * goal proportionally so the set still sums to 100. When the other goals have
 * no share to scale (all zero), the remainder is split evenly among them.
 */
export function rebalanceShares(
  goals: GoalLike[],
  editIndex: number,
  nextShare: number,
): GoalLike[] {
  const share = clampShare(nextShare);
  const remaining = 100 - share;
  const otherIdx = goals.map((_, i) => i).filter((i) => i !== editIndex);
  if (otherIdx.length === 0) {
    return goals.map((g, i) => (i === editIndex ? { ...g, sharePct: 100 } : g));
  }
  const otherTotal = otherIdx.reduce((s, i) => s + (goals[i]?.sharePct ?? 0), 0);
  const evenParts = evenSplit(remaining, otherIdx.length);

  return goals.map((g, i) => {
    if (i === editIndex) return { ...g, sharePct: share };
    const pos = otherIdx.indexOf(i);
    const nextOther =
      otherTotal > 0
        ? (g.sharePct / otherTotal) * remaining
        : (evenParts[pos] ?? 0);
    return { ...g, sharePct: nextOther };
  });
}

/**
 * Rebalance remaining goals to sum to 100 after one has been removed. If the
 * survivors already carry share it's scaled up proportionally; otherwise split
 * evenly. An empty result is returned untouched.
 */
export function redistributeAfterRemoval(goals: GoalLike[]): GoalLike[] {
  if (goals.length === 0) return goals;
  const total = goals.reduce((s, g) => s + g.sharePct, 0);
  if (total > 0) {
    return goals.map((g) => ({ ...g, sharePct: (g.sharePct / total) * 100 }));
  }
  const even = evenSplit(100, goals.length);
  return goals.map((g, i) => ({ ...g, sharePct: even[i] ?? 0 }));
}

/**
 * Append a brand-new goal and give it a fair even slice, scaling the existing
 * goals down proportionally so the total stays at 100.
 */
export function appendGoalWithEvenShare(
  goals: GoalLike[],
  goal: GoalLike,
): GoalLike[] {
  const count = goals.length + 1;
  const even = evenSplit(100, count);
  const newShare = even[count - 1] ?? 100;
  const rest = 100 - newShare;
  const existingTotal = goals.reduce((s, g) => s + g.sharePct, 0);
  const scaled = goals.map((g) => ({
    ...g,
    sharePct: existingTotal > 0 ? (g.sharePct / existingTotal) * rest : rest / goals.length,
  }));
  return [...scaled, { ...goal, sharePct: goals.length === 0 ? 100 : newShare }];
}

/** True when the goals' shares sum to ~100 (or the list is empty). */
export function sharesBalanced(goals: GoalLike[]): boolean {
  if (goals.length === 0) return true;
  const total = goals.reduce((s, g) => s + g.sharePct, 0);
  return Math.abs(total - 100) <= 0.5;
}
