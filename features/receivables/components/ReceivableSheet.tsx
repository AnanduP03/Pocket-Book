"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { FormError, FormField, FormHint } from "@/components/ui/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MoneyInput } from "@/features/shared/components/MoneyInput";
import { DatePicker } from "@/features/shared/components/DatePicker";
import { formatCurrency } from "@/lib/format/money";
import { formatDate, todayUtc } from "@/lib/format/date";
import { invalidateFor, qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import {
  addRecoveryAction,
  deleteReceivableAction,
  deleteRecoveryAction,
  listRecoveriesAction,
  unwriteOffAction,
  writeOffAction,
} from "../actions";
import { TYPE_LABELS } from "../lib/labels";
import { deriveStatus, isOverdue, outstandingPaise } from "../lib/status";
import { dueLine, reminderText } from "../lib/view";
import type { PlainReceivable } from "@/db/repositories/receivables";
import type { PlainRecovery } from "@/db/repositories/recoveries";
import type { PlainNamedSavingsGoal } from "@/db/repositories/settings";
import { SheetMoreMenu } from "@/features/shared/components/SheetMoreMenu";

const UNALLOCATED = "__none__";
const DAY = 86_400_000;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  receivable: PlainReceivable | null;
  currency: string;
  locale: string;
  savingsGoals: PlainNamedSavingsGoal[];
  onEdit: (r: PlainReceivable) => void;
};

export function ReceivableSheet(props: Props) {
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent side="bottom">
        {props.receivable ? <Body key={props.receivable.id} {...props} receivable={props.receivable} /> : null}
      </SheetContent>
    </Sheet>
  );
}

type Panel = "none" | "back" | "writeoff" | "delete";

function Body({ onOpenChange, receivable: r, currency, locale, savingsGoals, onEdit }: Props & { receivable: PlainReceivable }) {
  const queryClient = useQueryClient();
  const money = (p: number) => formatCurrency(p, currency, locale);
  const { data: recoveries = [], isLoading } = useQuery<PlainRecovery[]>({
    queryKey: qk.receivables.recoveries(r.id),
    queryFn: () => listRecoveriesAction(r.id),
  });
  const recovered = recoveries.reduce((s, x) => s + x.amountPaise, 0);
  const outstanding = outstandingPaise(r.principalPaise, recovered);
  const status = deriveStatus(r.principalPaise, recovered, r.writtenOff);
  const today = todayUtc();
  const due = r.expectedReturnDate ? new Date(r.expectedReturnDate) : null;
  const daysToDue = due ? Math.round((due.getTime() - today.getTime()) / DAY) : null;
  const overdue = isOverdue(due, status, today);
  const open = status === "outstanding" || status === "partial";

  const [panel, setPanel] = useState<Panel>("none");
  // Panels opened from the More menu sit below the history; bring them in.
  useEffect(() => {
    if (panel === "writeoff" || panel === "delete") {
      document.getElementById(`rcv-panel-${panel}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [panel]);
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState<Date>(today);
  const [note, setNote] = useState("");
  const [toSavings, setToSavings] = useState(false);
  const [goalId, setGoalId] = useState(UNALLOCATED);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  // One key per repayment being entered: a retry can't record it twice.
  const requestId = useRef<string | null>(null);

  async function after(res: { ok: true } | { ok: false; error: { code: string; message: string } }, msg: string) {
    if (!res.ok) {
      setError(res.error.message);
      if (res.error.code === "SYNC_FAILED") await invalidateFor(queryClient, "receivables");
      return false;
    }
    await invalidateFor(queryClient, "receivables");
    setError(null);
    toast.success(msg);
    return true;
  }

  const back = useMutation({
    mutationFn: () => {
      requestId.current ??= crypto.randomUUID();
      return addRecoveryAction(r.id, {
        amountPaise: amount,
        recoveredDate: date,
        toSavings,
        savingsGoalId: toSavings && goalId !== UNALLOCATED ? goalId : null,
        note: note.trim() || null,
        requestId: requestId.current,
      });
    },
    onSuccess: async (res) => {
      if (await after(res, amount >= outstanding ? "All back. Settled." : `${money(amount)} back`)) {
        requestId.current = null;
        setPanel("none");
        setAmount(0);
        setNote("");
      }
    },
    onError: () => setError("Couldn't save that. Check your connection and try again."),
  });

  const removeBack = useMutation({
    mutationFn: (id: string) => deleteRecoveryAction(id),
    onSuccess: (res) => after(res, "Repayment removed").then(() => setRemoving(null)),
    onError: () => setError("Couldn't remove it. Try again."),
  });

  const writeOff = useMutation({
    mutationFn: () => (r.writtenOff ? unwriteOffAction(r.id) : writeOffAction(r.id)),
    onSuccess: (res) => after(res, r.writtenOff ? "Back on the list" : "Written off").then(() => setPanel("none")),
    onError: () => setError("Couldn't save that. Try again."),
  });

  const del = useMutation({
    mutationFn: () => deleteReceivableAction(r.id),
    onSuccess: async (res) => {
      if (await after(res, "Deleted")) onOpenChange(false);
    },
    onError: () => setError("Couldn't delete it. Try again."),
  });

  const busy = back.isPending || removeBack.isPending || writeOff.isPending || del.isPending;

  async function remind() {
    const text = reminderText({ name: r.counterparty, outstanding: money(outstanding), purpose: r.purpose, type: r.type });
    const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({ text });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Reminder copied. Paste it into WhatsApp or a message.");
    } catch {
      toast.error("Couldn't copy the reminder");
    }
  }

  const progress = r.principalPaise > 0 ? Math.min(100, Math.round((recovered / r.principalPaise) * 100)) : 0;
  const line = r.writtenOff
    ? "Written off"
    : status === "settled"
      ? "All back"
      : (dueLine(daysToDue, due, locale) ?? "No date to expect it back");

  return (
    <>
      <div className="flex items-start gap-2 pr-10">
        <SheetHeader className="min-w-0 flex-1">
          <SheetTitle>{r.counterparty}</SheetTitle>
          <SheetDescription>
            {TYPE_LABELS[r.type]}
            {r.purpose ? ` · ${r.purpose}` : ""}
          </SheetDescription>
        </SheetHeader>
        <SheetMoreMenu
          label={`More for ${r.counterparty}`}
          disabled={busy}
          items={[
            { label: "Edit details", onSelect: () => onEdit(r) },
            ...(r.writtenOff
              ? [{ label: "Expect it back again", onSelect: () => writeOff.mutate() }]
              : open
                ? [{ label: "Write off", onSelect: () => setPanel("writeoff") }]
                : []),
            { label: "Delete", danger: true, onSelect: () => setPanel("delete") },
          ]}
        />
      </div>

      <section aria-label="Summary" className="flex flex-col gap-3">
        <div>
          <p className="text-sm text-(--muted)">{open ? "Still to come back" : "Lent"}</p>
          <p className="font-display pb-num text-4xl tracking-tight text-(--text)">
            {money(open ? outstanding : r.principalPaise)}
          </p>
          <p className={cn("text-sm", overdue ? "text-(--warning-text)" : "text-(--muted)")}>{line}</p>
        </div>
        {recovered > 0 ? (
          <div className="flex flex-col gap-1">
            <div
              className="h-1.5 overflow-hidden rounded-full bg-(--surface-2)"
              role="img"
              aria-label={`${money(recovered)} of ${money(r.principalPaise)} back`}
            >
              <div className="h-full rounded-full bg-(--accent)" style={{ width: `${progress}%` }} />
            </div>
            <p className="text-xs text-(--muted)">
              {money(recovered)} of {money(r.principalPaise)} back
            </p>
          </div>
        ) : null}
      </section>

      {open && panel !== "back" ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={busy}
            onClick={() => {
              setAmount(outstanding);
              setDate(today);
              setPanel("back");
            }}
          >
            Got money back
          </Button>
          <Button type="button" variant="outline" disabled={busy} onClick={remind}>
            <Send className="h-4 w-4" aria-hidden /> Send a reminder
          </Button>
        </div>
      ) : null}

      {panel === "back" ? (
        <section aria-label="Money back" className="flex flex-col gap-4 rounded-card border border-(--border) p-4">
          <FormField>
            <Label htmlFor="back-amount">How much came back</Label>
            <div className="flex flex-wrap gap-2">
              <Chip selected={amount === outstanding} onClick={() => setAmount(outstanding)}>
                All of it, {money(outstanding)}
              </Chip>
            </div>
            <MoneyInput id="back-amount" valueMinor={amount} onChangeMinor={setAmount} currency={currency} locale={locale} />
            {amount > outstanding ? <FormHint>That&rsquo;s more than the {money(outstanding)} still owed.</FormHint> : null}
          </FormField>
          <FormField>
            <Label htmlFor="back-date">Date</Label>
            <DatePicker id="back-date" value={date} onChange={(d) => setDate(d ?? today)} max={today} />
          </FormField>
          <FormField>
            <Label htmlFor="back-note">Note (optional)</Label>
            <Input id="back-note" value={note} maxLength={280} onChange={(e) => setNote(e.target.value)} />
          </FormField>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-(--text)">Put it straight into savings</p>
              <p className="text-xs text-(--muted)">
                {r.countsInFreeCash ? "It won't be added back to free cash." : "Adds a savings deposit for it."}
              </p>
            </div>
            <Switch checked={toSavings} onCheckedChange={setToSavings} ariaLabel="Put it straight into savings" />
          </div>
          {toSavings && savingsGoals.length > 0 ? (
            <FormField>
              <Label htmlFor="back-goal">Savings goal</Label>
              <Select value={goalId} onValueChange={setGoalId}>
                <SelectTrigger id="back-goal" className="h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNALLOCATED}>No particular goal</SelectItem>
                  {savingsGoals.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
          ) : null}
          <div className="flex gap-2">
            <Button type="button" disabled={busy || amount <= 0 || amount > outstanding} onClick={() => back.mutate()}>
              {back.isPending ? "Saving…" : amount <= 0 ? "Enter an amount" : "Save"}
            </Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setPanel("none")}>
              Cancel
            </Button>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="rcv-timeline" className="flex flex-col gap-2">
        <h3 id="rcv-timeline" className="text-sm font-semibold text-(--muted)">
          History
        </h3>
        <ol className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border)">
          {recoveries.map((x) => (
            <li key={x.id} className="flex min-h-12 items-center gap-3 px-4 py-2">
              <div className="min-w-0 flex-1">
                <p className="pb-num text-sm font-medium text-(--text)">{money(x.amountPaise)} back</p>
                <p className="truncate text-xs text-(--muted)">
                  {formatDate(new Date(x.recoveredDate), locale)}
                  {x.toSavings ? " · into savings" : ""}
                  {x.note ? ` · ${x.note}` : ""}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant={removing === x.id ? "danger" : "ghost"}
                disabled={busy}
                onClick={() => (removing === x.id ? removeBack.mutate(x.id) : setRemoving(x.id))}
              >
                {removing === x.id ? "Remove it" : "Remove"}
              </Button>
            </li>
          ))}
          <li className="flex min-h-12 items-center gap-3 px-4 py-2">
            <div className="min-w-0 flex-1">
              <p className="pb-num text-sm font-medium text-(--text)">{money(r.principalPaise)} went out</p>
              <p className="text-xs text-(--muted)">
                {formatDate(new Date(r.dateOut), locale)}
                {r.countsInFreeCash ? " · counted in free cash" : ""}
              </p>
            </div>
          </li>
        </ol>
        {isLoading ? <p className="text-xs text-(--muted)">Loading repayments…</p> : null}
      </section>

      <FormError message={error ?? undefined} />

      {panel === "writeoff" ? (
        <div id="rcv-panel-writeoff" className="flex flex-col gap-3 rounded-card border border-(--border) p-4">
          <p className="text-sm text-(--text)">
            Stop expecting the {money(outstanding)} still owed? It moves to Settled and stops showing as overdue. You can
            undo this later.
          </p>
          <div className="flex gap-2">
            <Button type="button" disabled={busy} onClick={() => writeOff.mutate()}>
              Write it off
            </Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setPanel("none")}>
              Cancel
            </Button>
          </div>
        </div>
      ) : panel === "delete" ? (
        <div id="rcv-panel-delete" className="flex flex-col gap-3 rounded-card border border-(--danger)/50 p-4">
          <p className="text-sm text-(--text)">
            Delete this and its repayments?
            {r.countsInFreeCash ? " Its Lent spending and Money back income go too." : ""} This can&rsquo;t be undone.
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="danger" disabled={busy} onClick={() => del.mutate()}>
              Delete it
            </Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setPanel("none")}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}
