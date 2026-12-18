"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { invalidateFor, qk } from "@/lib/query-keys";
import { toast } from "sonner";
import { Trash2, PiggyBank, Check, Ban } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { FormField } from "@/components/ui/form-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MoneyInput } from "@/features/shared/components/MoneyInput";
import { DatePicker } from "@/features/shared/components/DatePicker";
import { formatCurrency } from "@/lib/format/money";
import { formatDate, todayUtc } from "@/lib/format/date";
import { deriveStatus, outstandingPaise } from "../lib/status";
import { ReceivableStatusBadge } from "./ReceivableCard";
import {
  addRecoveryAction,
  deleteRecoveryAction,
  settleInFullAction,
  writeOffAction,
  unwriteOffAction,
} from "../actions";
import { listRecoveriesAction } from "../actions";
import type { PlainReceivable } from "@/db/repositories/receivables";
import type { PlainRecovery } from "@/db/repositories/recoveries";
import type { PlainNamedSavingsGoal } from "@/db/repositories/settings";

const UNALLOCATED = "__none__";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  receivable: PlainReceivable | null;
  currency: string;
  locale: string;
  savingsGoals: PlainNamedSavingsGoal[];
};

export function ReceivableHistorySheet({
  open,
  onOpenChange,
  receivable,
  currency,
  locale,
  savingsGoals,
}: Props) {
  const queryClient = useQueryClient();
  const id = receivable?.id ?? null;

  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState<Date>(todayUtc());
  const [note, setNote] = useState("");
  const [toSavings, setToSavings] = useState(false);
  const [goalId, setGoalId] = useState<string>(UNALLOCATED);

  const { data: recoveries = [], isLoading } = useQuery<PlainRecovery[]>({
    queryKey: qk.receivables.recoveries(id ?? ""),
    queryFn: () => (id ? listRecoveriesAction(id) : Promise.resolve([])),
    enabled: Boolean(open && id),
  });

  async function invalidateAll() {
    await invalidateFor(queryClient, "receivables");
  }

  const recovered = recoveries.reduce((s, r) => s + r.amountPaise, 0);
  const outstanding = receivable
    ? outstandingPaise(receivable.principalPaise, recovered)
    : 0;
  const status = receivable
    ? deriveStatus(receivable.principalPaise, recovered, receivable.writtenOff)
    : "outstanding";

  function resetForm() {
    setAmount(0);
    setDate(todayUtc());
    setNote("");
    setToSavings(false);
    setGoalId(UNALLOCATED);
  }

  const savingsPayload = () => ({
    toSavings,
    savingsGoalId: goalId === UNALLOCATED ? null : goalId,
  });

  // One idempotency key per submitted recovery: a retry after a lost
  // response (or a double tap) reuses it, so the server records it once.
  // Rotated after a success so the next recovery gets a fresh key.
  const requestIdRef = useRef<string | null>(null);
  useEffect(() => {
    // Different values = a different recovery: don't reuse the old key.
    requestIdRef.current = null;
  }, [id, amount, date, note, toSavings, goalId]);
  const addMutation = useMutation({
    mutationFn: () => {
      requestIdRef.current ??= crypto.randomUUID();
      return addRecoveryAction(id!, {
        amountPaise: amount,
        recoveredDate: date,
        note: note.trim() === "" ? null : note.trim(),
        ...savingsPayload(),
        requestId: requestIdRef.current,
      });
    },
    onSuccess: async (res) => {
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      requestIdRef.current = null;
      toast.success("Recovery recorded");
      resetForm();
      await invalidateAll();
    },
    onError: (err) => toast.error(err.message),
  });

  const settleMutation = useMutation({
    mutationFn: () => settleInFullAction(id!, savingsPayload()),
    onSuccess: async (res) => {
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success("Settled in full");
      resetForm();
      await invalidateAll();
    },
    onError: (err) => toast.error(err.message),
  });

  const writeOffMutation = useMutation({
    mutationFn: () =>
      receivable?.writtenOff ? unwriteOffAction(id!) : writeOffAction(id!),
    onSuccess: async (res) => {
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(receivable?.writtenOff ? "Restored" : "Written off");
      await invalidateAll();
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (recoveryId: string) => deleteRecoveryAction(recoveryId),
    onSuccess: async (res) => {
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success("Recovery removed");
      await invalidateAll();
    },
    onError: (err) => toast.error(err.message),
  });

  const busy =
    addMutation.isPending ||
    settleMutation.isPending ||
    writeOffMutation.isPending;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{receivable?.counterparty ?? "Receivable"}</SheetTitle>
          <SheetDescription>
            {receivable
              ? `${formatCurrency(outstanding, currency, locale)} outstanding of ${formatCurrency(receivable.principalPaise, currency, locale)}`
              : ""}
          </SheetDescription>
        </SheetHeader>

        {receivable ? (
          <div className="flex flex-1 flex-col gap-5">
            <div className="flex items-center gap-2">
              <ReceivableStatusBadge status={status} overdue={false} />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="ml-auto"
                disabled={busy}
                onClick={() => writeOffMutation.mutate()}
              >
                <Ban className="h-3.5 w-3.5" aria-hidden />
                {receivable.writtenOff ? "Restore" : "Write off"}
              </Button>
            </div>

            {/* Add recovery */}
            <div className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-(--border) p-4">
              <p className="text-sm font-medium text-(--text)">Record money back</p>

              <FormField>
                <Label htmlFor="recovery-amount">Amount</Label>
                <MoneyInput
                  id="recovery-amount"
                  valueMinor={amount}
                  onChangeMinor={setAmount}
                  currency={currency}
                  locale={locale}
                />
              </FormField>

              <FormField>
                <Label htmlFor="recovery-date">Date</Label>
                <DatePicker
                  id="recovery-date"
                  value={date}
                  onChange={(d) => setDate(d ?? todayUtc())}
                />
              </FormField>

              <FormField>
                <Label htmlFor="recovery-note">Note</Label>
                <Input
                  id="recovery-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional"
                />
              </FormField>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <PiggyBank className="h-4 w-4 text-(--muted)" aria-hidden />
                  <span className="text-sm text-(--text)">Move to Savings</span>
                </div>
                <Switch
                  checked={toSavings}
                  onCheckedChange={setToSavings}
                  ariaLabel="Move recovered amount to savings"
                />
              </div>

              {toSavings && savingsGoals.length > 0 ? (
                <FormField>
                  <Label>Savings goal</Label>
                  <Select value={goalId} onValueChange={setGoalId}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={UNALLOCATED}>Unallocated</SelectItem>
                      {savingsGoals.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              ) : null}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || outstanding <= 0}
                  onClick={() => settleMutation.mutate()}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden />
                  Settle in full
                </Button>
                <Button
                  type="button"
                  disabled={busy || amount <= 0}
                  onClick={() => addMutation.mutate()}
                >
                  {addMutation.isPending ? "Saving…" : "Add recovery"}
                </Button>
              </div>
            </div>

            {/* Ledger */}
            <div className="flex flex-col gap-2">
              <p className="text-caption uppercase tracking-[0.14em] text-(--muted)">
                History
              </p>
              {isLoading ? (
                <p className="text-sm text-(--muted)">Loading…</p>
              ) : recoveries.length === 0 ? (
                <p className="text-sm text-(--muted)">No recoveries yet.</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {recoveries.map((r) => (
                    <li
                      key={r.id}
                      className="flex items-center justify-between gap-2 rounded-[var(--radius-input)] border border-(--border) px-3 py-2"
                    >
                      <div className="flex flex-col">
                        <span className="tabular-nums text-(--text)">
                          {formatCurrency(r.amountPaise, currency, locale)}
                        </span>
                        <span className="text-caption text-(--muted)">
                          {formatDate(new Date(r.recoveredDate), locale)}
                          {r.toSavings ? " · to Savings" : ""}
                          {r.note ? ` · ${r.note}` : ""}
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={deleteMutation.isPending}
                        onClick={() => deleteMutation.mutate(r.id)}
                        aria-label="Remove recovery"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
