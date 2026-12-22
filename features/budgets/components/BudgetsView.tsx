"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { NavHeader } from "@/components/layout/BackLink";
import { SectionLabel } from "@/components/layout/SectionLabel";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { formatCurrency } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import type { BudgetsPageData } from "../queries";
import type { BudgetRow } from "../lib/overview";
import { BudgetBar, budgetCaption } from "./BudgetBar";

const BudgetForm = dynamic(() => import("./BudgetForm").then((m) => m.BudgetForm), {
  ssr: false,
});

export function BudgetsView({ data }: { data: BudgetsPageData }) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const money = (p: number) => formatCurrency(p, data.currency, data.locale);
  const byId = new Map(data.categories.map((c) => [c.id, c] as const));
  const monthLabel = new Intl.DateTimeFormat(data.locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(data.today));
  const editingCat = editingId ? byId.get(editingId) ?? null : null;

  const unbudgeted = data.categories
    .filter((c) => !data.current[c.id])
    .sort((a, b) => (data.unbudgetedSpend[b.id] ?? 0) - (data.unbudgetedSpend[a.id] ?? 0));
  const { plannedPaise, spentPaise, remainingPaise } = data.monthly;

  return (
    <div className="flex flex-col gap-6">
      <NavHeader
        back={{ href: "/money", label: "Money" }}
        title="Budgets"
        description="Plans for your everyday spending, per category. Bills aren't included: they're already promised."
      />

      {plannedPaise > 0 ? (
        <Card padding="lg" className="flex flex-col gap-3">
          <dl className="grid grid-cols-3 gap-2 text-sm">
            <div>
              <dt className="text-(--muted)">Planned</dt>
              <dd className="pb-amount pb-num text-lg font-semibold text-(--text)">{money(plannedPaise)}</dd>
            </div>
            <div>
              <dt className="text-(--muted)">Spent</dt>
              <dd className="pb-amount pb-num text-lg font-semibold text-(--text)">{money(spentPaise)}</dd>
            </div>
            <div>
              <dt className="text-(--muted)">{remainingPaise < 0 ? "Over" : "Left"}</dt>
              <dd
                className={cn(
                  "pb-amount pb-num text-lg font-semibold",
                  remainingPaise < 0 ? "text-(--danger-text)" : "text-(--text)",
                )}
              >
                {money(Math.abs(remainingPaise))}
              </dd>
            </div>
          </dl>
          <p className="text-xs text-(--muted)">
            Monthly budgets, {monthLabel}. The tick on each bar marks an even pace for today.
          </p>
        </Card>
      ) : null}

      {data.rows.length > 0 ? (
        <section className="flex flex-col gap-2">
          <SectionLabel>Your budgets</SectionLabel>
          <Card padding="none" className="overflow-hidden">
            <ul className="divide-y divide-(--border)">
              {data.rows.map((r) => (
                <BudgetItem
                  key={r.categoryId}
                  row={r}
                  name={byId.get(r.categoryId)?.name ?? "Category"}
                  icon={byId.get(r.categoryId)}
                  money={money}
                  onEdit={() => setEditingId(r.categoryId)}
                />
              ))}
            </ul>
          </Card>
        </section>
      ) : (
        <Card dashed className="text-sm text-(--muted)">
          No budgets yet. Pick a category below to set one; it starts this month
          and you can change it any time.
        </Card>
      )}

      {unbudgeted.length > 0 ? (
        <section className="flex flex-col gap-2">
          <SectionLabel>Add a budget</SectionLabel>
          <Card padding="none" className="overflow-hidden">
            <ul className="divide-y divide-(--border)">
              {unbudgeted.map((c) => {
                const s = data.unbudgetedSpend[c.id] ?? 0;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setEditingId(c.id)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-(--surface-2)/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)"
                    >
                      <CategoryIcon name={c.icon} color={c.color} size="sm" />
                      <span className="min-w-0 flex-1 truncate text-(--text)">{c.name}</span>
                      <span className="pb-num text-(--muted)">
                        {s > 0 ? `${money(s)} this month` : ""}
                      </span>
                      <Plus aria-hidden className="h-4 w-4 text-(--muted)" />
                      <span className="sr-only">Set a budget</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>
      ) : null}

      <BudgetForm
        open={editingCat !== null}
        onOpenChange={(o) => !o && setEditingId(null)}
        category={editingCat ? { id: editingCat.id, name: editingCat.name } : null}
        current={editingId ? data.current[editingId] ?? null : null}
        suggestionPaise={editingId ? data.unbudgetedSpend[editingId] : undefined}
        currency={data.currency}
        locale={data.locale}
        monthLabel={monthLabel}
      />
    </div>
  );
}

function BudgetItem({
  row,
  name,
  icon,
  money,
  onEdit,
}: {
  row: BudgetRow;
  name: string;
  icon: { icon: string; color: string } | undefined;
  money: (p: number) => string;
  onEdit: () => void;
}) {
  const s = row.status;
  const prev = row.previousSpentPaise;
  const prevLabel = s.period === "year" ? "last year by now" : "last month";
  return (
    <li>
      <button
        type="button"
        onClick={onEdit}
        className="flex w-full flex-col gap-2 px-4 py-3 text-left transition-colors hover:bg-(--surface-2)/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)"
      >
        <span className="flex items-center gap-2 text-sm">
          {icon ? <CategoryIcon name={icon.icon} color={icon.color} size="sm" /> : null}
          <span className="min-w-0 flex-1 truncate font-medium text-(--text)">
            {name}
            <span className="font-normal text-(--muted)">
              {" · "}
              {s.period === "year" ? "yearly" : "monthly"}
              {row.entry.rollover ? ", rolls over" : ""}
            </span>
          </span>
          <span
            className={cn(
              "pb-num shrink-0",
              s.state === "over" ? "text-(--danger-text)" : "text-(--muted)",
            )}
          >
            {budgetCaption(s.remainingPaise, s.state, money)}
          </span>
          <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-(--muted)" />
        </span>
        <BudgetBar usedRatio={s.usedRatio} elapsedRatio={s.elapsedRatio} state={s.state} />
        <span className="flex flex-wrap justify-between gap-x-3 text-xs text-(--muted)">
          <span className="pb-num">
            {money(s.spentPaise)} of {money(s.plannedPaise)}
            {s.carryPaise !== 0
              ? ` (${s.carryPaise > 0 ? "+" : "−"}${money(Math.abs(s.carryPaise))} carried)`
              : ""}
          </span>
          {prev !== null ? (
            <span className="pb-num">
              {money(prev)} {prevLabel}
            </span>
          ) : null}
        </span>
        {row.history.length > 1 ? (
          <span className="flex gap-1" aria-label={`Past months: ${row.history.map((h) => `${h.label} ${h.over ? "over" : "within"}`).join(", ")}`}>
            {row.history.map((h) => (
              <span
                key={h.label}
                title={`${h.label}: ${money(h.spentPaise)} of ${money(h.budgetPaise)}`}
                className={cn(
                  "rounded-xs px-1.5 py-0.5 text-[11px]",
                  h.over ? "bg-(--danger)/20 text-(--danger-text)" : "bg-(--surface-2) text-(--muted)",
                )}
              >
                {h.label}
              </span>
            ))}
          </span>
        ) : null}
      </button>
    </li>
  );
}
