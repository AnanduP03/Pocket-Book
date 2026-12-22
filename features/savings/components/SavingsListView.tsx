"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { useUndoableDelete } from "@/lib/hooks/use-undoable-delete";
import {
  ArrowDown,
  ArrowUp,
  PiggyBank,
  Target,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { NavHeader } from "@/components/layout/BackLink";
import { SectionLabel } from "@/components/layout/SectionLabel";
import { SavingsList } from "./SavingsList";
import {
  deleteSavingsAction,
  fetchSavings,
  fetchSavingsBalance,
} from "../actions";
import { formatCurrency } from "@/lib/format/money";
import type { PlainSavingsEntry } from "@/db/repositories/savings";
import type { PlainNamedSavingsGoal } from "@/db/repositories/settings";

// The add/edit sheet is closed on first paint. Loading it as its own
// client chunk keeps the form stack (react-hook-form, zod, resolvers)
// out of this page's entry scripts; it is fetched right after hydration.
const SavingsForm = dynamic(() => import("./SavingsForm").then((m) => m.SavingsForm), {
  ssr: false,
});

type Props = {
  initialEntries: PlainSavingsEntry[];
  initialBalance: number;
  /** Per-bucket balances, keyed by goalId; "" key is the unallocated
   *  bucket. Serialized from a `Map<string|null, number>` server-side. */
  initialBalanceByGoal: Record<string, number>;
  goals: PlainNamedSavingsGoal[];
  defaultCurrency: string;
  defaultLocale: string;
};

export function SavingsListView({
  initialEntries,
  initialBalance,
  initialBalanceByGoal,
  goals,
  defaultCurrency,
  defaultLocale,
}: Props) {
  const [creating, setCreating] = useState<"deposit" | "withdrawal" | null>(
    null,
  );

  const { data: entries = initialEntries } = useQuery<PlainSavingsEntry[]>({
    queryKey: qk.savings.list,
    queryFn: fetchSavings,
    initialData: initialEntries,
  });

  const { data: balance = initialBalance } = useQuery<number>({
    queryKey: qk.savings.balance,
    queryFn: fetchSavingsBalance,
    initialData: initialBalance,
  });

  // Savings entries can be tied to sweeps / recoveries, so no re-create:
  // the delete is deferred for the undo window (flushed on page hide).
  const { deleteOne } = useUndoableDelete<PlainSavingsEntry>({
    keys: [qk.savings.list],
    patches: [
      {
        key: qk.savings.balance,
        update: (b, items) =>
          typeof b === "number"
            ? items.reduce((sum, i) => sum - i.amountPaise, b)
            : b,
      },
    ],
    domains: ["savings"],
    action: deleteSavingsAction,
    label: () => "Entry deleted",
  });

  const goalCount = goals.length;
  const totalTargetPaise = goals.reduce((s, g) => s + g.amountPaise, 0);
  const goalsSavedPaise = goals.reduce(
    (s, g) => s + (initialBalanceByGoal[g.id] ?? 0),
    0,
  );
  // Whatever isn't in a goal. Without this line the balance and the goals
  // total disagree with no explanation.
  const unassignedPaise = balance - goalsSavedPaise;

  return (
    <div className="flex flex-col gap-6">
      <div className="rise-in" style={{ animationDelay: "0ms" }}>
        <NavHeader
          back={{ href: "/money", label: "Money" }}
          title="Savings"
          description="Month-end surpluses sweep here automatically. Add deposits or pull when you need cover."
          action={
            <div className="flex gap-2">
              {/* Nothing to take out of an empty balance. */}
              {balance > 0 ? (
                <Button type="button" variant="outline" onClick={() => setCreating("withdrawal")}>
                  <ArrowDown className="h-4 w-4" aria-hidden /> Withdraw
                </Button>
              ) : null}
              <Button type="button" onClick={() => setCreating("deposit")}>
                <ArrowUp className="h-4 w-4" aria-hidden /> Deposit
              </Button>
            </div>
          }
        />
      </div>

      <div className="rise-in" style={{ animationDelay: "60ms" }}>
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <span
                aria-hidden
                className="flex h-8 w-8 items-center justify-center rounded-input bg-(--accent)/40"
              >
                <PiggyBank className="h-4 w-4 text-(--text)" />
              </span>
              <CardTitle>Saved</CardTitle>
            </div>
          </CardHeader>
          <p
            className={
              balance >= 0
                ? "font-display text-4xl pb-num tracking-tight text-(--text) lg:text-5xl"
                : "font-display text-4xl pb-num tracking-tight text-(--danger-text) lg:text-5xl"
            }
          >
            {formatCurrency(balance, defaultCurrency, defaultLocale)}
          </p>
          {goalCount > 0 && unassignedPaise !== 0 ? (
            <p className="mt-1 pb-num text-sm text-(--muted)">
              {formatCurrency(goalsSavedPaise, defaultCurrency, defaultLocale)} in goals ·{" "}
              {formatCurrency(unassignedPaise, defaultCurrency, defaultLocale)} not in a goal
            </p>
          ) : null}
        </Card>
      </div>

      <section
        className="rise-in flex flex-col gap-3"
        style={{ animationDelay: "90ms" }}
      >
        <SectionLabel>Goals</SectionLabel>
        <Link
          href="/savings/goals"
          className="flex items-center gap-3 rounded-card border border-(--border) bg-(--surface) p-4 transition-colors hover:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
        >
          <span
            aria-hidden
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-input bg-(--accent)/30"
          >
            <Target className="h-4 w-4 text-(--text)" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-(--text)">
              {goalCount > 0
                ? `${goalCount} ${goalCount === 1 ? "goal" : "goals"}`
                : "Set savings goals"}
            </p>
            <p className="truncate text-xs text-(--muted)">
              {goalCount > 0
                ? `${formatCurrency(goalsSavedPaise, defaultCurrency, defaultLocale)} of ${formatCurrency(totalTargetPaise, defaultCurrency, defaultLocale)} saved`
                : "Name what you're saving for and split sweeps by share"}
            </p>
          </div>
          <ChevronRight
            className="h-4 w-4 shrink-0 text-(--muted)"
            aria-hidden
          />
        </Link>
      </section>

      <section
        className="rise-in flex flex-col gap-3"
        style={{ animationDelay: "120ms" }}
      >
        <SectionLabel
          trailing={
            entries.length > 0
              ? `${entries.length} ${entries.length === 1 ? "entry" : "entries"}`
              : undefined
          }
        >
          History
        </SectionLabel>
        <SavingsList
          entries={entries}
          onAdd={() => setCreating("deposit")}
          currency={defaultCurrency}
          locale={defaultLocale}
          onDelete={deleteOne}
          goalNames={Object.fromEntries(goals.map((g) => [g.id, g.name]))}
        />
      </section>

      <SavingsForm
        open={creating === "deposit"}
        onOpenChange={(open) => {
          if (!open) setCreating(null);
        }}
        mode="deposit"
        goals={goals}
        balanceByGoal={initialBalanceByGoal}
        defaultCurrency={defaultCurrency}
        defaultLocale={defaultLocale}
      />
      <SavingsForm
        open={creating === "withdrawal"}
        onOpenChange={(open) => {
          if (!open) setCreating(null);
        }}
        mode="withdrawal"
        goals={goals}
        balanceByGoal={initialBalanceByGoal}
        defaultCurrency={defaultCurrency}
        defaultLocale={defaultLocale}
      />

    </div>
  );
}
