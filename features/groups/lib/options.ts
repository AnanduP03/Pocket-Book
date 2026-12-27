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

/** Groups to offer: those still in use, plus the one already chosen. */
export function pickableGroups(
  groups: readonly GroupOption[],
  chosen: string | null | undefined,
): GroupOption[] {
  return groups.filter((g) => !g.finished || g.id === chosen);
}
