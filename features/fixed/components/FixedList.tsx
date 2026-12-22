"use client";

import { useMemo, type ReactNode } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { UpcomingBillCard } from "./UpcomingBillCard";
import { CompactBillCard } from "./CompactBillCard";
import { BillSection } from "./BillSection";
import type { BillCardActions } from "./BillCardMenu";
import type { StatusGroups } from "../lib/group-by-status";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import type { PlainCategory } from "@/db/repositories/categories";

/** One card per section, bills as divided rows (not a card each). */
const LIST_CLASS =
  "overflow-hidden rounded-card border border-(--border) bg-(--surface) divide-y divide-(--border)";

type Props = BillCardActions & {
  groups: StatusGroups;
  categories: PlainCategory[];
  currency: string;
  locale: string;
  /** The user's day (todayInTimeZone), for due-date captions. */
  today?: Date | undefined;
  busyId?: string | null;
  /** Shown when there are no bills at all (see EmptyState). */
  empty?: ReactNode;
};

/**
 * Renders the bills list in priority order: the bills that still need
 * attention first (Overdue → Upcoming → Skipped, as prominent cards), then
 * the settled ones behind collapsible headers (Paid, then Paused & ended)
 * as dense compact cards.
 */
/** Title for the paused/ended bucket; shared with the Bills header and
 *  status chips so all three use the same word. */
export function settledLabel(groups: { paused: unknown[]; ended: unknown[] }): string {
  if (groups.paused.length > 0 && groups.ended.length > 0) return "Paused & ended";
  return groups.ended.length > 0 ? "Ended" : "Paused";
}

export function FixedList({
  groups,
  categories,
  currency,
  locale,
  today,
  busyId,
  empty,
  ...actions
}: Props) {
  const categoryById = useMemo(() => {
    const m = new Map<string, PlainCategory>();
    for (const c of categories) m.set(c.id, c);
    return m;
  }, [categories]);

  const total =
    groups.overdue.length +
    groups.skipped.length +
    groups.upcoming.length +
    groups.paid.length +
    groups.paused.length +
    groups.ended.length;

  if (total === 0) {
    return empty ?? <EmptyState title="No bills yet" />;
  }

  const shared = { currency, locale, ...(today ? { now: today } : {}), ...actions };
  const cat = (f: PlainFixedExpense) => categoryById.get(f.categoryId);

  const settledTitle = settledLabel(groups);

  return (
    <div className="flex flex-col gap-5">
      {groups.overdue.length > 0 ? (
        <BillSection
          id="status-overdue"
          title="Due now"
          count={groups.overdue.length}
          tone="danger"
        >
          <ul className={LIST_CLASS}>
            {groups.overdue.map((f) => (
              <UpcomingBillCard
                key={f.id}
                fixed={f}
                category={cat(f)}
                section="overdue"
                busy={busyId === f.id}
                {...shared}
              />
            ))}
          </ul>
        </BillSection>
      ) : null}

      {groups.upcoming.length > 0 ? (
        <BillSection
          id="status-upcoming"
          title="Upcoming"
          count={groups.upcoming.length}
          tone="muted"
        >
          <ul className={LIST_CLASS}>
            {groups.upcoming.map((f) => (
              <UpcomingBillCard
                key={f.id}
                fixed={f}
                category={cat(f)}
                section="upcoming"
                busy={busyId === f.id}
                {...shared}
              />
            ))}
          </ul>
        </BillSection>
      ) : null}

      {groups.skipped.length > 0 ? (
        <BillSection
          id="status-skipped"
          title="Skipped"
          count={groups.skipped.length}
          tone="warning"
        >
          <ul className={LIST_CLASS}>
            {groups.skipped.map((f) => (
              <UpcomingBillCard
                key={f.id}
                fixed={f}
                category={cat(f)}
                section="skipped"
                busy={busyId === f.id}
                {...shared}
              />
            ))}
          </ul>
        </BillSection>
      ) : null}

      {groups.paid.length > 0 ? (
        <BillSection
          id="status-paid"
          title="Paid"
          count={groups.paid.length}
          collapsible
        >
          <ul className={LIST_CLASS}>
            {groups.paid.map((f) => (
              <CompactBillCard
                key={f.id}
                fixed={f}
                category={cat(f)}
                section="paid"
                busy={busyId === f.id}
                {...shared}
              />
            ))}
          </ul>
        </BillSection>
      ) : null}

      {groups.paused.length + groups.ended.length > 0 ? (
        <BillSection
          id="status-settled"
          title={settledTitle}
          count={groups.paused.length + groups.ended.length}
          collapsible
        >
          <ul className={LIST_CLASS}>
            {groups.paused.map((f) => (
              <CompactBillCard
                key={f.id}
                fixed={f}
                category={cat(f)}
                section="paused"
                busy={busyId === f.id}
                {...shared}
              />
            ))}
            {groups.ended.map((f) => (
              <CompactBillCard
                key={f.id}
                fixed={f}
                category={cat(f)}
                section="ended"
                busy={busyId === f.id}
                {...shared}
              />
            ))}
          </ul>
        </BillSection>
      ) : null}
    </div>
  );
}
