"use client";

import { useMemo } from "react";
import { AlertCircle, SkipForward } from "lucide-react";
import { CollapsibleSection } from "@/features/variable/components/CollapsibleSection";
import { FixedCard, type FixedCardSection } from "./FixedCard";
import type { StatusGroups } from "../lib/group-by-status";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import type { PlainCategory } from "@/db/repositories/categories";

type Props = {
  groups: StatusGroups;
  categories: PlainCategory[];
  currency: string;
  locale: string;
  onEdit: (f: PlainFixedExpense) => void;
  onHistory: (f: PlainFixedExpense) => void;
  onMarkPaid: (f: PlainFixedExpense) => void;
  onUnmarkPaid: (f: PlainFixedExpense) => void;
  onSkip: (f: PlainFixedExpense) => void;
  onUnskip: (f: PlainFixedExpense) => void;
  onToggleActive: (f: PlainFixedExpense) => void;
  onDelete: (f: PlainFixedExpense) => void;
  busyId?: string | null;
  emptyMessage?: string;
};

type QuietRow = { item: PlainFixedExpense; section: FixedCardSection };

export function FixedList({
  groups,
  categories,
  currency,
  locale,
  onEdit,
  onHistory,
  onMarkPaid,
  onUnmarkPaid,
  onSkip,
  onUnskip,
  onToggleActive,
  onDelete,
  busyId,
  emptyMessage,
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
    return (
      <div className="rounded-[var(--radius-card)] border border-dashed border-(--border) bg-(--surface) p-8 text-center">
        <p className="text-sm text-(--muted)">
          {emptyMessage ?? "No fixed expenses yet."}
        </p>
      </div>
    );
  }

  const cardProps = {
    categoryById,
    currency,
    locale,
    onEdit,
    onHistory,
    onMarkPaid,
    onUnmarkPaid,
    onSkip,
    onUnskip,
    onToggleActive,
    onDelete,
    busyId,
  };

  const quietRows: QuietRow[] = [
    ...groups.paid.map((item) => ({
      item,
      section: "paid" as FixedCardSection,
    })),
    ...groups.paused.map((item) => ({
      item,
      section: "paused" as FixedCardSection,
    })),
    ...groups.ended.map((item) => ({
      item,
      section: "ended" as FixedCardSection,
    })),
  ];

  const quietCount = quietRows.length;
  const quietTrailing = [
    groups.paid.length > 0 ? `Paid ${groups.paid.length}` : null,
    groups.paused.length > 0 ? `Paused ${groups.paid.length}` : null,
    groups.ended.length > 0 ? `Ended ${groups.ended.length}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex flex-col gap-5">
      {groups.overdue.length > 0 ? (
        <Section
          id="status-overdue"
          title="Overdue"
          count={groups.overdue.length}
          tone="danger"
        >
          <ul className="flex flex-col gap-2">
            {groups.overdue.map((f) => (
              <Row key={f.id} fixed={f} section="overdue" {...cardProps} />
            ))}
          </ul>
        </Section>
      ) : null}

      {groups.skipped.length > 0 ? (
        <Section
          id="status-skipped"
          title="Skipped"
          count={groups.skipped.length}
          tone="warning"
        >
          <ul className="flex flex-col gap-2">
            {groups.skipped.map((f) => (
              <Row key={f.id} fixed={f} section="skipped" {...cardProps} />
            ))}
          </ul>
        </Section>
      ) : null}

      {groups.upcoming.length > 0 ? (
        <Section
          id="status-upcoming"
          title="Upcoming"
          count={groups.upcoming.length}
          tone="muted"
        >
          <ul className="flex flex-col gap-2">
            {groups.upcoming.map((f) => (
              <Row key={f.id} fixed={f} section="upcoming" {...cardProps} />
            ))}
          </ul>
        </Section>
      ) : null}

      {quietCount > 0 ? (
        <CollapsibleSection title="Quiet" trailing={quietTrailing}>
          <ul className="flex flex-col gap-2">
            {quietRows.map(({ item, section }) => (
              <Row
                key={item.id}
                fixed={item}
                section={section}
                showStatusChip
                {...cardProps}
              />
            ))}
          </ul>
        </CollapsibleSection>
      ) : null}
    </div>
  );
}

function Section({
  id,
  title,
  count,
  tone,
  children,
}: {
  id: string;
  title: string;
  count: number;
  tone: "danger" | "warning" | "muted";
  children: React.ReactNode;
}) {
  const toneClass =
    tone === "danger"
      ? "text-(--danger)"
      : tone === "warning"
        ? "text-(--warning)"
        : "text-(--muted)";
  const Icon =
    tone === "danger" ? AlertCircle : tone === "warning" ? SkipForward : null;
  return (
    <section aria-labelledby={id}>
      <h2
        id={id}
        className={`mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] ${toneClass}`}
      >
        {Icon ? <Icon className="h-3 w-3" aria-hidden /> : null}
        {title} ({count})
      </h2>
      {children}
    </section>
  );
}

function Row({
  fixed,
  section,
  categoryById,
  currency,
  locale,
  onEdit,
  onHistory,
  onMarkPaid,
  onUnmarkPaid,
  onSkip,
  onUnskip,
  onToggleActive,
  onDelete,
  busyId,
  showStatusChip,
}: {
  fixed: PlainFixedExpense;
  section: FixedCardSection;
  categoryById: Map<string, PlainCategory>;
  currency: string;
  locale: string;
  onEdit: (f: PlainFixedExpense) => void;
  onHistory: (f: PlainFixedExpense) => void;
  onMarkPaid: (f: PlainFixedExpense) => void;
  onUnmarkPaid: (f: PlainFixedExpense) => void;
  onSkip: (f: PlainFixedExpense) => void;
  onUnskip: (f: PlainFixedExpense) => void;
  onToggleActive: (f: PlainFixedExpense) => void;
  onDelete: (f: PlainFixedExpense) => void;
  busyId?: string | null | undefined;
  showStatusChip?: boolean;
}) {
  return (
    <FixedCard
      fixed={fixed}
      category={categoryById.get(fixed.categoryId)}
      section={section}
      currency={currency}
      locale={locale}
      onEdit={onEdit}
      onHistory={onHistory}
      onMarkPaid={onMarkPaid}
      onUnmarkPaid={onUnmarkPaid}
      onSkip={onSkip}
      onUnskip={onUnskip}
      onToggleActive={onToggleActive}
      onDelete={onDelete}
      busy={busyId === fixed.id}
      showStatusChip={showStatusChip ?? false}
    />
  );
}
