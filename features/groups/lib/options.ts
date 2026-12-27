/** Groups as pickers and lists need them. Pure: `day` is passed in. */
export type GroupOption = {
  id: string;
  name: string;
  startDate: Date | null;
  endDate: Date | null;
  finished: boolean;
};

const time = (d: Date) => new Date(d).getTime();

/** Is `day` within the group's dates? Never for a group without a last day. */
export function runsOn(g: GroupOption, day: Date): boolean {
  return Boolean(
    !g.finished && g.startDate && g.endDate && time(g.startDate) <= time(day) && time(day) <= time(g.endDate),
  );
}

/**
 * The group a new expense on `day` starts in: the one whose dates cover it
 * (the latest to start, if two do). Open-ended groups are never assumed.
 */
export function groupForDay(groups: readonly GroupOption[], day: Date): string | null {
  const running = groups.filter((g) => runsOn(g, day));
  running.sort((a, b) => time(b.startDate!) - time(a.startDate!));
  return running[0]?.id ?? null;
}

/**
 * Groups to offer for an expense on `day`, the likeliest first: `first` (the
 * group being looked at, or the trip running that day), then the ones used
 * lately. Finished groups and trips over by `day` are left out unless kept.
 */
export function groupsForExpense(
  groups: readonly GroupOption[],
  { day, first, keep = [], recent = [] }: {
    day: Date;
    first: string | null;
    keep?: readonly (string | null | undefined)[];
    recent?: readonly string[];
  },
): GroupOption[] {
  const over = (g: GroupOption) => g.finished || Boolean(g.endDate && time(g.endDate) < time(day));
  const offered = groups.filter((g) => !over(g) || g.id === first || keep.includes(g.id));
  return byRecentUse(offered, first ? [first, ...recent] : recent);
}

/** `recent` ids first, in that order; the rest keep theirs. */
export function byRecentUse<T extends { id: string }>(groups: readonly T[], recent: readonly string[]): T[] {
  const rank = (g: T) => {
    const i = recent.indexOf(g.id);
    return i < 0 ? recent.length : i;
  };
  return [...groups].sort((a, b) => rank(a) - rank(b));
}

/**
 * The groups Spending shows: trips running now, then the one spent on last.
 * Groups with nothing in them yet come after every group in use.
 */
export function inUseFirst<T extends { phase: string; lastUsed: Date | null }>(rows: readonly T[]): T[] {
  const running = (r: T) => (r.phase === "running" ? 0 : 1);
  return rows
    .filter((r) => r.phase !== "past" && r.phase !== "finished")
    .sort((a, b) => running(a) - running(b) || (b.lastUsed ? time(b.lastUsed) : 0) - (a.lastUsed ? time(a.lastUsed) : 0));
}

/** Groups to offer: those still in use, plus the one already chosen. */
export function pickableGroups(
  groups: readonly GroupOption[],
  chosen: string | null | undefined,
): GroupOption[] {
  return groups.filter((g) => !g.finished || g.id === chosen);
}
