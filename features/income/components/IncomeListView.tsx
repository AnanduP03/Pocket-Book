"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { useUndoableDelete } from "@/lib/hooks/use-undoable-delete";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { NavHeader } from "@/components/layout/BackLink";
import { SectionLabel } from "@/components/layout/SectionLabel";
import { IncomeList } from "./IncomeList";
import { createIncomeAction, deleteIncomeAction, fetchIncome } from "../actions";
import { formatCurrency } from "@/lib/format/money";
import { formatDate } from "@/lib/format/date";
import type { PlainIncomeEntry } from "@/db/repositories/income";

// The add/edit sheet is closed on first paint. Loading it as its own
// client chunk keeps the form stack (react-hook-form, zod, resolvers)
// out of this page's entry scripts; it is fetched right after hydration.
const IncomeForm = dynamic(() => import("./IncomeForm").then((m) => m.IncomeForm), {
  ssr: false,
});

type Props = {
  initial: PlainIncomeEntry[];
  defaultCurrency: string;
  defaultLocale: string;
};

export function IncomeListView({
  initial,
  defaultCurrency,
  defaultLocale,
}: Props) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<PlainIncomeEntry | null>(null);

  const { data: entries = initial } = useQuery<PlainIncomeEntry[]>({
    queryKey: qk.income.list,
    queryFn: fetchIncome,
    initialData: initial,
  });

  const today = new Date();
  const todayUtc = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
  );
  const active = entries.find(
    (e) => new Date(e.effectiveDate).getTime() <= todayUtc.getTime(),
  );

  const { deleteOne } = useUndoableDelete<PlainIncomeEntry>({
    keys: [qk.income.all],
    domains: ["income"],
    action: deleteIncomeAction,
    restore: (e) =>
      createIncomeAction({
        amountPaise: e.amountPaise,
        effectiveDate: e.effectiveDate,
        note: e.note,
      }),
    label: () => "Income entry deleted",
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="rise-in" style={{ animationDelay: "0ms" }}>
        <NavHeader
          back={{ href: "/money", label: "Money" }}
          title="Income"
          description="Track each income rate change. The most recent entry effective on or before today is what the dashboard uses."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" aria-hidden /> New entry
            </Button>
          }
        />
      </div>

      <div className="rise-in" style={{ animationDelay: "60ms" }}>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Current rate</CardTitle>
              <CardDescription>
                {active
                  ? `From ${formatDate(new Date(active.effectiveDate), defaultLocale)}`
                  : "No income logged yet"}
              </CardDescription>
            </div>
          </CardHeader>
          <p
            className={
              active
                ? "font-display text-4xl pb-num tracking-tight text-(--text) lg:text-5xl"
                : "font-display text-4xl pb-num tracking-tight text-(--muted) lg:text-5xl"
            }
          >
            {active
              ? formatCurrency(
                  active.amountPaise,
                  defaultCurrency,
                  defaultLocale,
                )
              : "—"}
          </p>
        </Card>
      </div>

      <section
        className="rise-in flex flex-col gap-3"
        style={{ animationDelay: "120ms" }}
      >
        <SectionLabel>History</SectionLabel>
        <IncomeList
          entries={entries}
          onAdd={() => setCreating(true)}
          currency={defaultCurrency}
          locale={defaultLocale}
          onEdit={(e) => setEditing(e)}
          onDelete={deleteOne}
        />
      </section>

      <IncomeForm
        open={creating}
        onOpenChange={setCreating}
        defaultCurrency={defaultCurrency}
        defaultLocale={defaultLocale}
      />
      <IncomeForm
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        defaultCurrency={defaultCurrency}
        defaultLocale={defaultLocale}
        {...(editing ? { entry: editing } : {})}
      />

    </div>
  );
}
