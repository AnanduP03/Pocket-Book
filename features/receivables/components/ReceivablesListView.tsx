"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, HandCoins, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { NavHeader } from "@/components/layout/BackLink";
import { Collapse } from "@/components/ui/collapse";
import { qk } from "@/lib/query-keys";
import { formatCurrency } from "@/lib/format/money";
import { todayUtc } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import { ReceivableSheet } from "./ReceivableSheet";
import { fetchReceivables, fetchRecoveredTotals } from "../actions";
import { TYPE_LABELS } from "../lib/labels";
import { dueLine, toRows, type ReceivableRow } from "../lib/view";
import type { PlainReceivable } from "@/db/repositories/receivables";
import type { PlainNamedSavingsGoal } from "@/db/repositories/settings";

// The add/edit sheet is closed on first paint: load its chunk after hydration.
const ReceivableForm = dynamic(() => import("./ReceivableForm").then((m) => m.ReceivableForm), {
  ssr: false,
});

type Props = {
  initial: PlainReceivable[];
  initialRecovered: Record<string, number>;
  defaultCurrency: string;
  defaultLocale: string;
  savingsGoals: PlainNamedSavingsGoal[];
};

export function ReceivablesListView({ initial, initialRecovered, defaultCurrency, defaultLocale, savingsGoals }: Props) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<PlainReceivable | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const money = (p: number) => formatCurrency(p, defaultCurrency, defaultLocale);

  const { data: items = initial } = useQuery<PlainReceivable[]>({
    queryKey: qk.receivables.list,
    queryFn: fetchReceivables,
    initialData: initial,
  });
  const { data: recovered = initialRecovered } = useQuery<Record<string, number>>({
    queryKey: qk.receivables.recovered,
    queryFn: fetchRecoveredTotals,
    initialData: initialRecovered,
  });

  const { open, closed } = useMemo(() => toRows(items, recovered, todayUtc()), [items, recovered]);
  const totalOut = open.reduce((s, r) => s + r.outstandingPaise, 0);
  const late = open.filter((r) => r.overdue);
  const latePaise = late.reduce((s, r) => s + r.outstandingPaise, 0);
  const people = new Set(open.map((r) => r.item.counterparty.trim().toLowerCase())).size;
  const selected = items.find((i) => i.id === openId) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <NavHeader
        back={{ href: "/money", label: "Money" }}
        title="Owed to you"
        description="Money you've lent or paid that should come back."
        action={
          items.length > 0 ? (
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" aria-hidden /> Add
            </Button>
          ) : undefined
        }
      />

      {items.length === 0 ? (
        <EmptyState
          icon={<HandCoins />}
          title="Nothing owed to you"
          description="Lent a friend money, paid a deposit, or covered something for work? Add it so it doesn't slip away."
          action={
            <Button type="button" onClick={() => setCreating(true)}>
              Add money owed to you
            </Button>
          }
        />
      ) : (
        <>
          <section aria-label="Total" className="flex flex-col gap-1">
            <p className="text-sm text-(--muted)">Still to come back</p>
            <p className="font-display pb-num text-5xl tracking-tight text-(--text)">{money(totalOut)}</p>
            <p className="text-sm text-(--muted)">
              {open.length === 0
                ? "Everything's back."
                : `From ${people} ${people === 1 ? "person" : "people"}`}
              {latePaise > 0 ? (
                <span className="text-(--warning-text)">
                  {" "}
                  · {money(latePaise)} is late
                </span>
              ) : null}
            </p>
          </section>

          {open.length > 0 ? (
            <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
              {open.map((row) => (
                <Row key={row.item.id} row={row} money={money} locale={defaultLocale} onOpen={setOpenId} />
              ))}
            </ul>
          ) : null}

          {closed.length > 0 ? (
            <section className="flex flex-col gap-2">
              <button
                type="button"
                className="flex min-h-11 items-center gap-1 self-start text-sm font-medium text-(--muted) hover:text-(--text)"
                aria-expanded={showClosed}
                onClick={() => setShowClosed((v) => !v)}
              >
                <ChevronRight className={cn("h-4 w-4 transition-transform", showClosed && "rotate-90")} aria-hidden />
                Settled ({closed.length})
              </button>
              <Collapse open={showClosed}>
                <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
                  {closed.map((row) => (
                    <Row key={row.item.id} row={row} money={money} locale={defaultLocale} onOpen={setOpenId} />
                  ))}
                </ul>
              </Collapse>
            </section>
          ) : null}
        </>
      )}

      <ReceivableForm
        open={creating}
        onOpenChange={setCreating}
        defaultCurrency={defaultCurrency}
        defaultLocale={defaultLocale}
      />
      <ReceivableForm
        open={Boolean(editing)}
        onOpenChange={(o) => {
          if (!o) setEditing(null);
        }}
        defaultCurrency={defaultCurrency}
        defaultLocale={defaultLocale}
        {...(editing ? { receivable: editing } : {})}
      />
      <ReceivableSheet
        open={Boolean(selected) && !editing}
        onOpenChange={(o) => {
          if (!o) setOpenId(null);
        }}
        receivable={selected}
        currency={defaultCurrency}
        locale={defaultLocale}
        savingsGoals={savingsGoals}
        onEdit={(r) => setEditing(r)}
      />
    </div>
  );
}

function Row({
  row,
  money,
  locale,
  onOpen,
}: {
  row: ReceivableRow<PlainReceivable>;
  money: (p: number) => string;
  locale: string;
  onOpen: (id: string) => void;
}) {
  const { item, status } = row;
  const done = status === "settled" || status === "written_off";
  const sub = done
    ? status === "written_off"
      ? "Written off"
      : "All back"
    : [
        item.purpose ?? TYPE_LABELS[item.type],
        row.recoveredPaise > 0 ? `${money(row.recoveredPaise)} back` : null,
        dueLine(row.daysToDue, item.expectedReturnDate ? new Date(item.expectedReturnDate) : null, locale),
      ]
        .filter(Boolean)
        .join(" · ");
  const pct = item.principalPaise > 0 ? Math.min(100, (row.recoveredPaise / item.principalPaise) * 100) : 0;
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(item.id)}
        className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-(--surface-2) focus-visible:bg-(--surface-2)"
      >
        <div className="min-w-0 flex-1">
          <p className={cn("truncate font-medium", done ? "text-(--muted)" : "text-(--text)")}>{item.counterparty}</p>
          <p className={cn("truncate text-sm", row.overdue ? "text-(--warning-text)" : "text-(--muted)")}>{sub}</p>
          {!done && row.recoveredPaise > 0 ? (
            <div className="mt-1.5 h-1 w-full max-w-40 overflow-hidden rounded-full bg-(--surface-2)" aria-hidden>
              <div className="h-full rounded-full bg-(--accent)" style={{ width: `${pct}%` }} />
            </div>
          ) : null}
        </div>
        <span className={cn("pb-num shrink-0 font-medium", done ? "text-(--muted)" : "text-(--text)")}>
          {money(done ? item.principalPaise : row.outstandingPaise)}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-(--muted)" aria-hidden />
      </button>
    </li>
  );
}
