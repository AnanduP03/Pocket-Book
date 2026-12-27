"use client";

import { useMemo, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { CreditCard, Layers, Trash2 } from "lucide-react";
import { useCards } from "@/features/cards/components/CardsContext";
import { useGroups } from "@/features/groups/components/GroupsContext";
import { Button } from "@/components/ui/button";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { formatCurrency } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import { groupByDay } from "../lib/group-by-day";
import type { PlainVariable } from "@/db/repositories/variable";
import type { PlainCategory } from "@/db/repositories/categories";

type Props = {
  items: PlainVariable[];
  categories: PlainCategory[];
  locale: string;
  onEdit: (e: PlainVariable) => void;
  onDelete: (e: PlainVariable) => void;
  /** Shown when the list is empty (see EmptyState). */
  empty?: ReactNode;
  /** When set, the row gets checkbox treatment and clicks toggle selection
   *  instead of opening edit/delete. */
  selectMode?: boolean;
  selectedIds?: Set<string>;
  /** Called when the user long-presses a row outside select mode — used
   *  to enter select mode on touch. Click-toggle is handled via onSelectToggle. */
  onLongPress?: (e: PlainVariable) => void;
  onSelectToggle?: (e: PlainVariable) => void;
  /** When set, no day headings: one group under this label, and each row
   *  shows its date (used when sorted by amount). */
  flatLabel?: string | undefined;
  /** The user's day (todayInTimeZone) for Today / Yesterday headings. */
  today?: Date | undefined;
  /** Whole-day totals by yyyy-mm-dd, shown beside each day heading. */
  dayTotals?: Map<string, number> | null | undefined;
};

const LONG_PRESS_MS = 450;

export function VariableList({
  items,
  categories,
  locale,
  onEdit,
  onDelete,
  empty,
  selectMode = false,
  selectedIds,
  onLongPress,
  onSelectToggle,
  flatLabel,
  today,
  dayTotals,
}: Props) {
  const router = useRouter();
  const cardName = new Map(useCards().map((c) => [c.id, c.name] as const));
  const groupName = new Map(useGroups().map((g) => [g.id, g.name] as const));
  const categoryById = useMemo(() => {
    const m = new Map<string, PlainCategory>();
    for (const c of categories) m.set(c.id, c);
    return m;
  }, [categories]);

  const groups = useMemo(
    () =>
      flatLabel
        ? items.length > 0
          ? [{ dateKey: "all", label: flatLabel, items }]
          : []
        : groupByDay(items, locale, today),
    [items, locale, flatLabel, today],
  );
  const dayFmt = useMemo(
    () => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }),
    [locale],
  );

  // Long-press detection: pointerdown starts a timer; pointerup/cancel
  // clears it; if the timer fires first, treat it as a long-press.
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressFired = useRef(false);
  const startLongPress = (e: PlainVariable) => {
    if (selectMode || !onLongPress || e.linked) return;
    longPressFired.current = false;
    longPressTimer.current = setTimeout(() => {
      longPressFired.current = true;
      onLongPress(e);
    }, LONG_PRESS_MS);
  };
  const cancelLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  if (items.length === 0) {
    return empty ?? <EmptyState title="Nothing logged yet" />;
  }

  return (
    <div className="flex flex-col gap-5">
      {groups.map((g) => (
        <section key={g.dateKey} aria-labelledby={`day-${g.dateKey}`}>
          <div className="mb-2 flex items-baseline justify-between px-1">
            <h2 id={`day-${g.dateKey}`} className="text-sm font-semibold text-(--muted)">
              {g.label}
            </h2>
            {flatLabel ? null : (
              <span className="pb-num text-sm text-(--muted)">
                {formatCurrency(
                  dayTotals?.get(g.dateKey) ?? g.items.reduce((s, e) => s + e.amountPaise, 0),
                  g.items[0]?.currency ?? "INR",
                  locale,
                )}
              </span>
            )}
          </div>
          {/* One card per day with divided rows (as on Bills): denser, so
              a phone shows twice the rows. The row itself opens the editor;
              only Delete keeps a button, and it's undoable. */}
          <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
            {g.items.map((e) => {
              const c = categoryById.get(e.categoryId);
              const selected = selectedIds?.has(e.id) ?? false;
              const amount = formatCurrency(e.amountPaise, e.currency, locale);
              const name = c?.name ?? "Unknown";
              const onMainClick = () => {
                // A long-press already switched to select mode: don't also
                // open the editor when the finger lifts.
                if (longPressFired.current) {
                  longPressFired.current = false;
                  return;
                }
                // Lent money is changed from Owed to you, where it lives.
                if (e.linked) {
                  if (!selectMode) router.push("/receivables");
                  return;
                }
                if (selectMode) onSelectToggle?.(e);
                else onEdit(e);
              };
              return (
                <li
                  key={e.id}
                  className={cn(
                    "flex items-center gap-1 pr-2 transition-colors",
                    selected && "bg-(--accent)/15",
                  )}
                  onPointerDown={() => startLongPress(e)}
                  onPointerUp={cancelLongPress}
                  onPointerCancel={cancelLongPress}
                  onPointerLeave={cancelLongPress}
                >
                  <button
                    type="button"
                    data-list-row
                    onClick={onMainClick}
                    aria-pressed={selectMode ? selected : undefined}
                    aria-label={
                      selectMode
                        ? `${selected ? "Deselect" : "Select"} ${name} ${amount}`
                        : e.linked
                          ? `${e.note ?? name} ${amount}, open in Owed to you`
                          : `Edit ${name} ${amount}${e.note ? `, ${e.note}` : ""}`
                    }
                    className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left transition-colors hover:bg-(--surface-2)/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)"
                  >
                    {selectMode ? (
                      <span
                        aria-hidden
                        className={cn(
                          "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border",
                          selected
                            ? "border-(--accent) bg-(--accent)/40"
                            : "border-(--control-border)",
                        )}
                      >
                        {selected ? (
                          <span className="block h-2.5 w-2.5 rounded-full bg-(--text)" />
                        ) : null}
                      </span>
                    ) : c ? (
                      <CategoryIcon name={c.icon} color={c.color} size="md" />
                    ) : (
                      <span
                        className="inline-flex h-9 w-9 items-center justify-center rounded-input bg-(--surface-2) text-xs text-(--muted)"
                        aria-hidden
                      >
                        ?
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-(--text)">
                        {e.note || name}
                      </span>
                      {e.note || e.tags.length > 0 || flatLabel || e.cardId || e.groupId ? (
                      <span className="flex min-w-0 items-center gap-1.5 text-xs text-(--muted)">
                        {flatLabel ? (
                          <span className="shrink-0 pb-num">
                            {dayFmt.format(new Date(e.date))}
                            {e.note ? " ·" : ""}
                          </span>
                        ) : null}
                        {e.note ? <span className="truncate">{e.linked ? `${name} · in Owed to you` : name}</span> : null}
                        {e.tags.map((t) => (
                          <span
                            key={t}
                            className="shrink-0 rounded-full bg-(--surface-2) px-1.5 py-0.5 text-caption"
                          >
                            {t}
                          </span>
                        ))}
                        {e.groupId && groupName.has(e.groupId) ? (
                          <span className="inline-flex min-w-0 items-center gap-1">
                            <Layers className="h-3 w-3 shrink-0" aria-hidden />
                            <span className="truncate">{groupName.get(e.groupId)}</span>
                          </span>
                        ) : null}
                        {e.cardId ? (
                          <span className="inline-flex shrink-0 items-center gap-1">
                            <CreditCard className="h-3 w-3" aria-hidden />
                            {cardName.get(e.cardId) ?? "Card"}
                          </span>
                        ) : null}
                      </span>
                      ) : null}
                    </span>
                    <span className="pb-amount shrink-0 pb-num text-sm font-semibold text-(--text)">
                      {amount}
                    </span>
                  </button>
                  {!selectMode && !e.linked ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="shrink-0 text-(--muted) hover:text-(--danger-text)"
                      aria-label={`Delete ${name} ${amount}`}
                      onClick={() => onDelete(e)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
