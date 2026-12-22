"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { invalidateFor, qk } from "@/lib/query-keys";
import { toast } from "sonner";
import { HandCoins, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { NavHeader } from "@/components/layout/BackLink";
import { SectionLabel } from "@/components/layout/SectionLabel";
import { ConfirmDialog } from "@/features/shared/components/ConfirmDialog";
import { ReceivablesHeroCard } from "./ReceivablesHeroCard";
import { ReceivableCard } from "./ReceivableCard";
import { ReceivableHistorySheet } from "./ReceivableHistorySheet";
import { fetchReceivables, fetchRecoveredTotals, deleteReceivableAction } from "../actions";
import { formatCurrency } from "@/lib/format/money";
import type { PlainReceivable } from "@/db/repositories/receivables";
import type { PlainNamedSavingsGoal } from "@/db/repositories/settings";

// The add/edit sheet is closed on first paint. Loading it as its own
// client chunk keeps the form stack (react-hook-form, zod, resolvers)
// out of this page's entry scripts; it is fetched right after hydration.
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

export function ReceivablesListView({
  initial,
  initialRecovered,
  defaultCurrency,
  defaultLocale,
  savingsGoals,
}: Props) {
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<PlainReceivable | null>(null);
  const [managing, setManaging] = useState<PlainReceivable | null>(null);
  const [deleting, setDeleting] = useState<PlainReceivable | null>(null);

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

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteReceivableAction(id),
    onSuccess: async (res) => {
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success("Receivable deleted");
      await invalidateFor(queryClient, "receivables");
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="rise-in" style={{ animationDelay: "0ms" }}>
        <NavHeader
          back={{ href: "/money", label: "Money" }}
          title="Owed to you"
          description="Money that's left your wallet but is still yours — loans given, deposits, and pending refunds. Track what's outstanding and log it as it comes back."
          action={
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" aria-hidden /> New receivable
            </Button>
          }
        />
      </div>

      <div className="rise-in" style={{ animationDelay: "60ms" }}>
        <ReceivablesHeroCard
          items={items}
          recovered={recovered}
          currency={defaultCurrency}
          locale={defaultLocale}
        />
      </div>

      <section className="rise-in flex flex-col gap-3" style={{ animationDelay: "120ms" }}>
        <SectionLabel>All receivables</SectionLabel>
        {items.length === 0 ? (
          <EmptyState
            icon={<HandCoins />}
            title="Nothing owed to you"
            description="Track money that should come back: a loan to a friend, a deposit, a pending refund."
            action={
              <Button type="button" onClick={() => setCreating(true)}>
                Add a receivable
              </Button>
            }
          />
        ) : (
          <div className="flex flex-col gap-2">
            {items.map((r) => (
              <ReceivableCard
                key={r.id}
                receivable={r}
                recoveredPaise={recovered[r.id] ?? 0}
                currency={defaultCurrency}
                locale={defaultLocale}
                onManage={setManaging}
                onEdit={setEditing}
                onDelete={setDeleting}
              />
            ))}
          </div>
        )}
      </section>

      <ReceivableForm
        open={creating}
        onOpenChange={setCreating}
        defaultCurrency={defaultCurrency}
        defaultLocale={defaultLocale}
      />
      <ReceivableForm
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        defaultCurrency={defaultCurrency}
        defaultLocale={defaultLocale}
        {...(editing ? { receivable: editing } : {})}
      />

      <ReceivableHistorySheet
        open={Boolean(managing)}
        onOpenChange={(open) => {
          if (!open) setManaging(null);
        }}
        receivable={managing}
        currency={defaultCurrency}
        locale={defaultLocale}
        savingsGoals={savingsGoals}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title="Delete this receivable?"
        description={
          deleting
            ? `${deleting.counterparty} · ${formatCurrency(deleting.principalPaise, defaultCurrency, defaultLocale)}. This also removes its recovery history.`
            : undefined
        }
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (deleting) {
            const target = deleting;
            setDeleting(null);
            deleteMutation.mutate(target.id);
          }
        }}
      />
    </div>
  );
}
