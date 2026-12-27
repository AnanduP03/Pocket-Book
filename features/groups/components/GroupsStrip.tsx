import Link from "next/link";
import { ChevronRight, Layers } from "lucide-react";
import type { GroupRow } from "../queries";
import { GroupRows } from "./GroupRows";

const SHOWN = 2;

/** On Spending: the groups in use, or a quiet way in when there are none. */
export function GroupsStrip({ rows, currency, locale, today }: { rows: GroupRow[]; currency: string; locale: string; today: Date }) {
  const current = rows.filter((r) => r.phase !== "past" && r.phase !== "finished");
  if (current.length === 0) {
    return (
      <Link
        href="/groups"
        className="flex min-h-12 items-center gap-3 rounded-card border border-(--border) bg-(--surface) px-4 text-sm text-(--muted) transition-colors hover:text-(--text) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
      >
        <Layers className="h-4 w-4" aria-hidden />
        <span className="flex-1">{rows.length > 0 ? "Groups" : "Track a trip or project in a group"}</span>
        <ChevronRight className="h-4 w-4" aria-hidden />
      </Link>
    );
  }
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="text-sm font-semibold text-(--muted)">Groups</h2>
        <Link href="/groups" className="text-sm font-medium text-(--muted) hover:text-(--text)">
          All groups
        </Link>
      </div>
      <GroupRows rows={current.slice(0, SHOWN)} currency={currency} locale={locale} today={today} />
    </section>
  );
}
