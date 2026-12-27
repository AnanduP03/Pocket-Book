import type { GroupPhase } from "./detail";

type Dates = { startDate: Date | null; endDate: Date | null };
const DAY = 86_400_000;

/** "10 to 15 Feb", "28 Dec 2026 to 3 Jan 2027", "Since 4 Jan", or null. */
export function datesLabel(g: Dates, locale: string, today: Date): string | null {
  if (!g.startDate) return null;
  const start = new Date(g.startDate);
  const end = g.endDate ? new Date(g.endDate) : null;
  const thisYear = today.getUTCFullYear();
  const withYear = start.getUTCFullYear() !== thisYear || (end !== null && end.getUTCFullYear() !== thisYear);
  const fmt = (d: Date, month = true) =>
    new Intl.DateTimeFormat(locale, {
      day: "numeric",
      ...(month ? { month: "short" } : {}),
      ...(month && withYear ? { year: "numeric" } : {}),
      timeZone: "UTC",
    }).format(d);
  if (!end) return `Since ${fmt(start)}`;
  if (start.getTime() === end.getTime()) return fmt(start);
  const sameMonth = start.getUTCFullYear() === end.getUTCFullYear() && start.getUTCMonth() === end.getUTCMonth();
  return `${fmt(start, !sameMonth)} to ${fmt(end)}`;
}

/** Where a group stands today: "Day 2 of 6", "Starts in 3 days", "Finished". */
export function phaseLabel(phase: GroupPhase, g: Dates, today: Date): string | null {
  const days = (a: Date, b: Date) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / DAY);
  if (phase === "finished") return "Finished";
  if (phase === "running") return `Day ${days(g.startDate!, today) + 1} of ${days(g.startDate!, g.endDate!) + 1}`;
  if (phase === "upcoming") {
    const n = days(today, g.startDate!);
    return n === 1 ? "Starts tomorrow" : `Starts in ${n} days`;
  }
  return null;
}
