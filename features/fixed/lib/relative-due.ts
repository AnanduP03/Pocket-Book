import { daysBetween } from "./billing";
import { formatDate } from "@/lib/format/date";

export type RelativeDueTone = "overdue" | "due" | "upcoming";

export type RelativeDue = {
  label: string;
  tone: RelativeDueTone;
};

/**
 * Relative phrasing for a bill's due date, e.g. "Today", "Tomorrow",
 * "In 3 days", "Overdue by 2 days", or an absolute "Due Jul 30" once the
 * date is more than a week out. Pure — the caller passes `now` so this
 * stays testable. Day math reuses the billing engine's UTC `daysBetween`.
 */
export function relativeDue(
  due: Date,
  now: Date,
  locale: string = "en-IN",
): RelativeDue {
  const diff = daysBetween(now, due); // days from now → due (negative = past)

  if (diff < 0) {
    const overdueBy = -diff;
    return {
      label: `Overdue by ${overdueBy} ${overdueBy === 1 ? "day" : "days"}`,
      tone: "overdue",
    };
  }
  if (diff === 0) return { label: "Today", tone: "due" };
  if (diff === 1) return { label: "Tomorrow", tone: "upcoming" };
  if (diff <= 7) return { label: `In ${diff} days`, tone: "upcoming" };
  return { label: `Due ${formatDate(due, locale)}`, tone: "upcoming" };
}
