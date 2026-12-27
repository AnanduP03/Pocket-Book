"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, ListPlus, Pencil, Receipt, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { NavHeader } from "@/components/layout/BackLink";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import type { EditableExpense } from "@/features/variable/components/VariableForm";
import { emitAppEvent } from "@/lib/events";
import { formatCurrency } from "@/lib/format/money";
import { setGroupFinishedAction } from "../actions";
import { datesLabel, phaseLabel } from "../lib/labels";
import type { GroupPageData } from "../queries";
import { AddExpensesSheet } from "./AddExpensesSheet";
import { GroupForm } from "./GroupForm";
import { PlanBar } from "./PlanBar";

// Closed on first paint, and the same sheet Spending uses: its own chunk.
const VariableForm = dynamic(() => import("@/features/variable/components/VariableForm").then((m) => m.VariableForm), {
  ssr: false,
});

const PAGE = 5;
const entryRow =
  "flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-(--surface-2)/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)";
const heading = "px-1 text-sm font-semibold text-(--muted)";
const list = "divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)";

export function GroupDetailView({ data }: { data: GroupPageData }) {
  const { group, phase, detail, entries, categories, cardNames, billNames, currency, locale, today, timeZone } = data;
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [expense, setExpense] = useState<EditableExpense | null>(null);
  const [order, setOrder] = useState<"newest" | "biggest">("newest");
  const [shown, setShown] = useState(PAGE);
  const [pending, startTransition] = useTransition();
  const money = (p: number) => formatCurrency(p, currency, locale);
  const catById = new Map(categories.map((c) => [c.id, c]));
  const dayFmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const sorted = useMemo(
    () => (order === "biggest" ? [...entries].sort((a, b) => b.amountPaise - a.amountPaise) : entries),
    [entries, order],
  );

  const tagged = useMemo(() => entries.flatMap((e) => (e.expense ? [e.expense] : [])), [entries]);

  const { trip } = detail;
  const about = [phaseLabel(phase, group, today), datesLabel(group, locale, today)].filter(Boolean).join(", ");
  // Before and after only when there's something in them.
  const figures = trip
    ? [
        ...(trip.beforePaise > 0 ? [{ label: "Before", value: money(trip.beforePaise) }] : []),
        { label: "During", value: money(trip.duringPaise) },
        ...(trip.afterPaise > 0 ? [{ label: "After", value: money(trip.afterPaise) }] : []),
        {
          label: trip.elapsedDays < trip.days && trip.elapsedDays > 0 ? "A day so far" : "A day",
          value: trip.perDayPaise === null ? "Not started" : money(trip.perDayPaise),
        },
      ]
    : [];
  const left = group.plannedPaise ? group.plannedPaise - detail.totalPaise : null;
  const spendingLink = `/variable?group=${group.id}&range=all`;

  function openEntry(e: GroupPageData["entries"][number]) {
    if (!e.expense) return;
    // Lent money is changed from Owed to you, as in Spending.
    if (e.expense.linked) return router.push("/receivables");
    setExpense({
      id: e.id,
      date: e.date,
      amountPaise: e.amountPaise,
      categoryId: e.categoryId,
      note: e.title,
      cardId: e.cardId,
      groupId: group.id,
      ...e.expense,
    });
  }

  function setFinished(finished: boolean) {
    startTransition(async () => {
      const res = await setGroupFinishedAction(group.id, finished).catch(() => null);
      if (!res?.ok) {
        toast.error(res ? res.error.message : "Couldn't reach the server. Try again.");
        return;
      }
      toast.success(finished ? `${group.name} finished` : `${group.name} is in use again`);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <NavHeader
        back={{ href: "/groups", label: "Groups" }}
        title={group.name}
        {...(about ? { description: about } : {})}
        action={
          <Button type="button" variant="outline" onClick={() => setEditing(true)}>
            <Pencil className="h-4 w-4" aria-hidden /> Edit
          </Button>
        }
      />

      <section aria-label="Total" className="flex flex-col gap-1">
        <p className="text-sm text-(--muted)">Spent in total</p>
        <p className="pb-amount pb-num font-display text-5xl tracking-tight text-(--text)">{money(detail.totalPaise)}</p>
        {left !== null && group.plannedPaise ? (
          <div className="flex max-w-md flex-col gap-2 pt-1">
            <PlanBar spentPaise={detail.totalPaise} plannedPaise={group.plannedPaise} className="h-2" />
            <p className={left < 0 ? "text-sm text-(--danger-text)" : "text-sm text-(--muted)"}>
              <span className="pb-amount pb-num">{money(Math.abs(left))}</span> {left < 0 ? "over" : "left of"}{" "}
              {left < 0 ? "the planned " : ""}
              <span className="pb-amount pb-num">{money(group.plannedPaise)}</span>
              {left < 0 ? "" : " planned"}
            </p>
          </div>
        ) : null}
        {!trip && detail.count > 0 ? (
          <p className="text-sm text-(--muted)">
            <span className="pb-amount pb-num">{money(detail.thisYearPaise)}</span> this year
          </p>
        ) : null}
        {!group.countsInBudgets ? (
          <p className="text-sm text-(--muted)">Kept out of your category budgets.</p>
        ) : null}
        {billNames.length > 0 ? (
          <p className="text-sm text-(--muted)">
            Payments of {billNames.join(", ")} count here as they&apos;re recorded.
          </p>
        ) : null}
      </section>

      {detail.count === 0 ? (
        <EmptyState
          icon={<Receipt />}
          title="Nothing in it yet"
          description={
            group.finished
              ? "It's finished, so new expenses don't go in it. You can still add ones you logged earlier."
              : "Pick this group when you log an expense. Or add ones you logged earlier."
          }
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {group.finished ? null : (
                <Button type="button" onClick={() => emitAppEvent("pocketbook:open-quick-log")}>
                  Log an expense
                </Button>
              )}
              <Button type="button" variant="outline" onClick={() => setAdding(true)}>
                Add earlier expenses
              </Button>
            </div>
          }
        />
      ) : (
        <>
          {figures.length > 0 ? (
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-(--border) bg-(--border) sm:grid-flow-col sm:auto-cols-fr sm:grid-cols-none">
              {figures.map((f) => (
                <Figure key={f.label} label={f.label} value={f.value} />
              ))}
            </dl>
          ) : null}

          <section className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={heading}>
                {detail.count} {detail.count === 1 ? "payment" : "payments"}
              </h2>
              <SegmentedControl
                ariaLabel="Order"
                size="sm"
                value={order}
                onChange={setOrder}
                options={[
                  { value: "newest", label: "Newest" },
                  { value: "biggest", label: "Biggest" },
                ]}
              />
            </div>
            <Button type="button" variant="outline" className="self-start" onClick={() => setAdding(true)}>
              <ListPlus className="h-4 w-4" aria-hidden /> Add earlier expenses
            </Button>
            <ul className={list}>
              {sorted.slice(0, shown).map((e) => {
                const c = catById.get(e.categoryId);
                const name = c?.name ?? "Unknown";
                const row = (
                  <>
                    {c ? <CategoryIcon name={c.icon} color={c.color} /> : null}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-(--text)">{e.title || name}</span>
                      <span className="block truncate text-xs text-(--muted)">
                        {dayFmt.format(new Date(e.date))}
                        {e.kind === "bill" ? ", bill" : e.title ? `, ${name}` : ""}
                      </span>
                    </span>
                    <span className="pb-amount pb-num shrink-0 text-sm font-semibold text-(--text)">
                      {money(e.amountPaise)}
                    </span>
                  </>
                );
                // A bill's payment is changed on Bills, an expense right here.
                return (
                  <li key={e.id}>
                    {e.expense ? (
                      <button
                        type="button"
                        onClick={() => openEntry(e)}
                        aria-label={`${e.expense.linked ? "Open in Owed to you" : "Edit"} ${e.title || name} ${money(e.amountPaise)}`}
                        className={entryRow}
                      >
                        {row}
                      </button>
                    ) : (
                      <Link href={`/fixed?q=${encodeURIComponent(e.title ?? "")}`} className={entryRow}>
                        {row}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {entries.length > shown ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => setShown((n) => n + 50)}>
                  Show more ({entries.length - shown} left)
                </Button>
              ) : (
                <span />
              )}
              <Link
                href={spendingLink}
                className="inline-flex min-h-11 items-center px-1 text-sm font-medium text-(--accent-text) hover:underline"
              >
                See these in Spending
              </Link>
            </div>
          </section>

          <Bars detail={detail} locale={locale} money={money} />

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <section className="flex min-w-0 flex-col gap-2">
              <h2 className={heading}>Where it went</h2>
              <ul className={list}>
                {detail.byCategory.map((s) => {
                  const c = catById.get(s.key);
                  return (
                    <Slice
                      key={s.key}
                      icon={c ? <CategoryIcon name={c.icon} color={c.color} size="sm" /> : null}
                      name={c?.name ?? "Unknown"}
                      value={money(s.totalPaise)}
                      share={s.totalPaise / detail.totalPaise}
                      color={c?.color}
                    />
                  );
                })}
              </ul>
            </section>
            <section className="flex min-w-0 flex-col gap-2">
              <h2 className={heading}>How it was paid</h2>
              <ul className={list}>
                {detail.byCard.map((s) => (
                  <Slice
                    key={s.key}
                    icon={
                      s.key === "none" ? (
                        <Wallet className="h-4 w-4 text-(--muted)" aria-hidden />
                      ) : (
                        <CreditCard className="h-4 w-4 text-(--muted)" aria-hidden />
                      )
                    }
                    name={s.key === "none" ? "UPI, cash or bank" : (cardNames[s.key] ?? "Card")}
                    value={money(s.totalPaise)}
                    share={s.totalPaise / detail.totalPaise}
                  />
                ))}
              </ul>
            </section>
          </div>
        </>
      )}

      <div className="flex flex-col items-start gap-1">
        <Button type="button" variant="outline" disabled={pending} onClick={() => setFinished(!group.finished)}>
          {group.finished ? "Use this group again" : "Finish this group"}
        </Button>
        <p className="px-1 text-xs text-(--muted)">
          {group.finished
            ? "It isn't offered when you log an expense."
            : "It stops being offered when you log an expense. Its total stays here."}
        </p>
      </div>

      {adding ? (
        <AddExpensesSheet
          onClose={() => setAdding(false)}
          group={group}
          categories={categories}
          currency={currency}
          locale={locale}
          today={today}
        />
      ) : null}
      <VariableForm
        open={expense !== null}
        onOpenChange={(open) => {
          if (!open) setExpense(null);
        }}
        categories={categories}
        defaultCurrency={currency}
        defaultLocale={locale}
        expense={expense ?? undefined}
        recentForPrediction={tagged}
        timeZone={timeZone}
      />
      {editing ? (
        <GroupForm open onOpenChange={setEditing} group={group} currency={currency} locale={locale} />
      ) : null}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 bg-(--surface) px-4 py-3 max-sm:last:odd:col-span-2">
      <dt className="text-xs text-(--muted)">{label}</dt>
      <dd className="pb-amount pb-num text-base font-semibold text-(--text)">{value}</dd>
    </div>
  );
}

function Slice({ icon, name, value, share, color }: { icon: React.ReactNode; name: string; value: string; share: number; color?: string | undefined }) {
  return (
    <li className="flex min-h-14 items-center gap-3 px-4 py-2.5">
      <span className="inline-flex w-7 shrink-0 justify-center">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex items-baseline justify-between gap-3 text-sm">
          <span className="truncate font-medium text-(--text)">{name}</span>
          <span className="pb-amount pb-num shrink-0 font-semibold text-(--text)">{value}</span>
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-(--surface-2)">
            <span
              className="block h-full rounded-full"
              style={{ width: `${Math.max(2, share * 100)}%`, backgroundColor: color ?? "var(--muted)" }}
            />
          </span>
          <span className="pb-num w-9 shrink-0 text-right text-xs text-(--muted)">{Math.round(share * 100)}%</span>
        </span>
      </span>
    </li>
  );
}

/** Spending per day of a trip, or per month. The tallest bar carries its amount;
 *  every bar has its date and amount for a pointer or a screen reader. */
function Bars({ detail, locale, money }: { detail: GroupPageData["detail"]; locale: string; money: (p: number) => string }) {
  const { unit, items } = detail.bars;
  const max = Math.max(0, ...items.map((b) => b.totalPaise));
  if (items.length < 2 || max === 0) return null;
  const fmt = new Intl.DateTimeFormat(locale, {
    ...(unit === "day" ? { day: "numeric", month: "short" } : { month: "short" }),
    timeZone: "UTC",
  });
  const label = (b: { start: Date }) => fmt.format(new Date(b.start));
  const top = items.find((b) => b.totalPaise === max)!;
  return (
    <section className="flex flex-col gap-2">
      <h2 className={heading}>{unit === "day" ? "Day by day" : "Month by month"}</h2>
      <div className="flex flex-col gap-3 rounded-card border border-(--border) bg-(--surface) p-4">
        <p className="text-sm text-(--muted)">
          Most {unit === "day" ? "on" : "in"} {label(top)}: <span className="pb-amount pb-num text-(--text)">{money(max)}</span>
        </p>
        <ol className="flex h-28 items-end gap-0.5">
          {items.map((b) => (
            <li
              key={new Date(b.start).getTime()}
              title={`${label(b)}: ${money(b.totalPaise)}`}
              className="flex h-full min-w-0 flex-1 items-end justify-center"
            >
              <span className="sr-only">
                {label(b)}: {money(b.totalPaise)}
              </span>
              <span
                aria-hidden
                className={
                  b.totalPaise > 0
                    ? "block w-full max-w-6 rounded-t-xs bg-(--accent)"
                    : "block h-px w-full max-w-6 bg-(--border)"
                }
                style={b.totalPaise > 0 ? { height: `${Math.max(3, (b.totalPaise / max) * 100)}%` } : undefined}
              />
            </li>
          ))}
        </ol>
        <div aria-hidden className="flex justify-between text-xs text-(--muted)">
          <span>{label(items[0]!)}</span>
          <span>{label(items.at(-1)!)}</span>
        </div>
      </div>
    </section>
  );
}
