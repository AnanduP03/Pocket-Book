/**
 * What a goal still needs, in one line, for the goal rows on Savings.
 * Pure so it can be tested; money is formatted by the caller.
 */
export type GoalPlan =
  | { kind: "reached" }
  /** Still time: save `perMonthPaise` a month to hit the target date. */
  | { kind: "on_track"; remainingPaise: number; perMonthPaise: number; monthsLeft: number }
  /** The target date has passed and the goal isn't reached. */
  | { kind: "overdue"; remainingPaise: number };

/** Whole calendar months from `today`'s month to the target's month. */
function calendarMonthsBetween(today: Date, target: Date): number {
  return (
    (target.getUTCFullYear() - today.getUTCFullYear()) * 12 +
    (target.getUTCMonth() - today.getUTCMonth())
  );
}

export function goalPlan(
  savedPaise: number,
  targetPaise: number,
  targetDate: Date,
  today: Date,
): GoalPlan {
  const remainingPaise = Math.max(0, targetPaise - savedPaise);
  if (remainingPaise === 0) return { kind: "reached" };
  // Counting the target month itself: a target in this month leaves one
  // month to save in, next month leaves two.
  const monthsLeft = calendarMonthsBetween(today, targetDate) + 1;
  if (monthsLeft <= 0) return { kind: "overdue", remainingPaise };
  return {
    kind: "on_track",
    remainingPaise,
    perMonthPaise: Math.ceil(remainingPaise / monthsLeft),
    monthsLeft,
  };
}
