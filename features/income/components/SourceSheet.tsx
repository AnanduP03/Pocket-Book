"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Label } from "@/components/ui/label";
import { FormError, FormField, FormHint } from "@/components/ui/form-field";
import { MoneyInput } from "@/features/shared/components/MoneyInput";
import { DatePicker } from "@/features/shared/components/DatePicker";
import { formatCurrency } from "@/lib/format/money";
import { invalidateFor } from "@/lib/query-keys";
import {
  changeIncomeAmountAction,
  deleteIncomeReceiptAction,
  deleteIncomeSourceAction,
  recordSourcePaymentAction,
  removeIncomeAmountAction,
  stopIncomeSourceAction,
  type ActionResult,
} from "../actions";
import {
  averageReceived,
  expectedAmount,
  paydayFor,
  receiptFor,
  sourceStatus,
  type LedgerReceipt,
  type Period,
} from "../lib/ledger";
import { amountTimeline, monthLabel, pastPayLine, paydaySentence, shortDate, statusLine } from "../lib/view-model";
import { MonthSelect } from "./MonthSelect";
import type { PlainIncomeSource } from "@/db/repositories/income";
import { SheetMoreMenu } from "@/features/shared/components/SheetMoreMenu";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  source: PlainIncomeSource | null;
  /** The month whose payment the sheet records. */
  period: Period;
  receipts: (LedgerReceipt & { note?: string | null })[];
  current: Period;
  today: Date;
  currency: string;
  locale: string;
  onEditDetails: (s: PlainIncomeSource) => void;
};

type Panel = "none" | "record" | "amount" | "stop" | "delete";

export function SourceSheet(props: Props) {
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent side="bottom">
        {props.source ? (
          // Keyed so switching source or month starts from fresh state.
          <SourceSheetBody key={`${props.source.id}:${props.period}`} {...props} source={props.source} />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function SourceSheetBody({
  onOpenChange,
  source,
  period,
  receipts,
  current,
  today,
  currency,
  locale,
  onEditDetails,
}: Props & { source: PlainIncomeSource }) {
  const queryClient = useQueryClient();
  const money = (p: number) => formatCurrency(p, currency, locale);
  const status = sourceStatus(source, receipts, period, today);
  const receipt = receiptFor(receipts, source.id, period) as (LedgerReceipt & { note?: string | null }) | undefined;
  const expected = expectedAmount(source, period);
  const payday = paydayFor(source, period);
  const avg = averageReceived(source, receipts, current);

  // Open the record form straight away only once pay is due.
  const [panel, setPanel] = useState<Panel>(() =>
    status.kind === "due_today" || status.kind === "late" ? "record" : "none",
  );
  const [error, setError] = useState<string | null>(null);
  // Panels opened from the More menu can sit below the fold; bring them in.
  useEffect(() => {
    if (panel === "amount" || panel === "stop" || panel === "delete") {
      document.getElementById(`src-panel-${panel}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [panel]);
  const [amount, setAmount] = useState(() =>
    receipt && receipt.status === "received" ? receipt.amountPaise : expected,
  );
  const [date, setDate] = useState<Date>(() =>
    receipt?.receivedDate ? new Date(receipt.receivedDate) : payday.getTime() <= today.getTime() ? payday : today,
  );
  const currentAmount = expectedAmount(source, current) || ([...source.amounts].sort((a, b) => (a.fromPeriod < b.fromPeriod ? 1 : -1))[0]?.amountPaise ?? 0);
  const [newAmount, setNewAmount] = useState(currentAmount);
  const [fromPeriod, setFromPeriod] = useState<Period>(current);
  const [endPeriod, setEndPeriod] = useState<Period>(current);
  const [removing, setRemoving] = useState<string | null>(null);

  async function done<T>(res: ActionResult<T>, message: string, close = false) {
    if (!res.ok) {
      setError(res.error.message);
      return false;
    }
    await invalidateFor(queryClient, "income");
    setError(null);
    toast.success(message);
    if (close) onOpenChange(false);
    else setPanel("none");
    return true;
  }

  const record = useMutation({
    mutationFn: (status: "received" | "skipped") =>
      recordSourcePaymentAction({
        sourceId: source.id,
        period,
        status,
        amountPaise: status === "skipped" ? 0 : amount,
        receivedDate: status === "skipped" ? null : date,
        note: receipt?.note ?? null,
      }),
    onSuccess: (res, st) =>
      done(
        res,
        st === "skipped"
          ? "Marked as not coming"
          : period === current
            ? "Marked received"
            : `Marked received. It counts toward ${monthLabel(period, locale, false)}.`,
      ),
    onError: () => setError("Couldn't save that. Check your connection and try again."),
  });

  const undoRecord = useMutation({
    mutationFn: () => deleteIncomeReceiptAction(receipt!.id),
    onSuccess: (res) => done(res, "Marked as not received yet"),
    onError: () => setError("Couldn't clear it. Try again."),
  });

  const changeAmount = useMutation({
    mutationFn: () => changeIncomeAmountAction(source.id, { amountPaise: newAmount, fromPeriod }),
    onSuccess: (res) => done(res, `New amount from ${monthLabel(fromPeriod, locale)}`),
    onError: () => setError("Couldn't save that. Try again."),
  });

  const removeStep = useMutation({
    mutationFn: (p: string) => removeIncomeAmountAction(source.id, p),
    onSuccess: (res) => done(res, "Amount change removed"),
    onError: () => setError("Couldn't remove it. Try again."),
  });

  const stop = useMutation({
    mutationFn: (p: Period | null) => stopIncomeSourceAction(source.id, p),
    onSuccess: (res, p) => done(res, p ? `Stops after ${monthLabel(p, locale)}` : "Resumed"),
    onError: () => setError("Couldn't save that. Try again."),
  });

  const del = useMutation({
    mutationFn: () => deleteIncomeSourceAction(source.id),
    onSuccess: (res) => done(res, `${source.name} deleted`, true),
    onError: () => setError("Couldn't delete it. Try again."),
  });

  const busy =
    record.isPending || undoRecord.isPending || changeAmount.isPending || removeStep.isPending || stop.isPending || del.isPending;

  const canReceive = status.kind !== "inactive";
  const stopped = source.endPeriod !== null;
  const isFuture = payday.getTime() > today.getTime();

  return (
    <>
        <div className="flex items-start gap-2 pr-10">
          <SheetHeader className="min-w-0 flex-1">
            <SheetTitle>{source.name}</SheetTitle>
            <SheetDescription>
              {paydaySentence(source)}
              {stopped ? ` Ends after ${monthLabel(source.endPeriod!, locale)}.` : ""}
            </SheetDescription>
          </SheetHeader>
          <SheetMoreMenu
            label={`More for ${source.name}`}
            disabled={busy}
            items={[
              { label: "Edit name and payday", onSelect: () => onEditDetails(source) },
              { label: "Change amount", onSelect: () => setPanel("amount") },
              stopped
                ? { label: "Resume", onSelect: () => stop.mutate(null) }
                : { label: "Stop this income", onSelect: () => setPanel("stop") },
              { label: "Delete", danger: true, onSelect: () => setPanel("delete") },
            ]}
          />
        </div>

        {/* The month's payment */}
        <section aria-labelledby="src-month" className="flex flex-col gap-3 rounded-card border border-(--border) p-4">
          <div className="flex items-baseline justify-between gap-3">
            <h3 id="src-month" className="text-sm font-semibold text-(--text)">
              Pay for {monthLabel(period, locale)}
            </h3>
            <p className="pb-num text-sm font-semibold text-(--text)">
              {status.kind === "received" ? money(status.amountPaise) : status.kind === "skipped" ? money(0) : money(expected)}
            </p>
          </div>
          <p className="text-xs text-(--muted)">
            {status.kind === "received" || status.kind === "skipped"
              ? pastPayLine(status, period, locale, payday)
              : statusLine(status, locale, period, period)}
          </p>

          {panel === "record" && canReceive ? (
            <div className="flex flex-col gap-4">
              <FormField>
                <Label htmlFor="rcv-amount">Amount received</Label>
                <MoneyInput id="rcv-amount" valueMinor={amount} onChangeMinor={setAmount} currency={currency} locale={locale} />
                {amount !== expected && expected > 0 ? (
                  <FormHint>
                    {amount < expected
                      ? `${money(expected - amount)} less than usual. Only this month changes.`
                      : `${money(amount - expected)} more than usual. Only this month changes.`}
                  </FormHint>
                ) : null}
              </FormField>
              <FormField>
                <Label htmlFor="rcv-date">Date it arrived</Label>
                <DatePicker id="rcv-date" value={date} onChange={(d) => setDate(d ?? today)} max={today} />
                {isFuture && !receipt ? <FormHint>Payday is {shortDate(payday, locale)}.</FormHint> : null}
              </FormField>
              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={busy || amount <= 0} onClick={() => record.mutate("received")}>
                  {amount <= 0 ? "Enter an amount" : "Mark received"}
                </Button>
                {status.kind !== "skipped" ? (
                  <Button type="button" variant="outline" disabled={busy} onClick={() => record.mutate("skipped")}>
                    Not coming this month
                  </Button>
                ) : null}
                {receipt ? (
                  <Button type="button" variant="ghost" disabled={busy} onClick={() => setPanel("none")}>
                    Cancel
                  </Button>
                ) : null}
              </div>
            </div>
          ) : status.kind === "upcoming" ? (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setPanel("record")}>
                It&rsquo;s arrived
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => record.mutate("skipped")}>
                Not coming this month
              </Button>
            </div>
          ) : receipt ? (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setPanel("record")}>
                Edit
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => undoRecord.mutate()}>
                {receipt.status === "skipped" ? "It’s coming after all" : "Mark as not received"}
              </Button>
            </div>
          ) : null}
        </section>

        {/* Amount history */}
        <section aria-labelledby="src-amounts" className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <h3 id="src-amounts" className="text-sm font-semibold text-(--muted)">
              Amount
            </h3>
          </div>

          {panel === "amount" ? (
            <div id="src-panel-amount" className="flex flex-col gap-4 rounded-card border border-(--border) p-4">
              <FormField>
                <Label htmlFor="new-amount">New take-home amount</Label>
                <MoneyInput id="new-amount" valueMinor={newAmount} onChangeMinor={setNewAmount} currency={currency} locale={locale} />
                {avg !== null ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Chip selected={newAmount === avg} onClick={() => setNewAmount(avg)}>
                      6-month average {money(avg)}
                    </Chip>
                  </div>
                ) : null}
              </FormField>
              <FormField>
                <Label htmlFor="new-from">From</Label>
                <MonthSelect id="new-from" value={fromPeriod} onChange={setFromPeriod} current={current} locale={locale} />
                <FormHint>
                  {fromPeriod < current
                    ? `This changes ${monthLabel(fromPeriod, locale)} onward, including past months.`
                    : `Months before ${monthLabel(fromPeriod, locale)} keep their amount.`}
                </FormHint>
              </FormField>
              <div className="flex gap-2">
                <Button
                  type="button"
                  disabled={busy || newAmount <= 0 || newAmount === currentAmount}
                  onClick={() => changeAmount.mutate()}
                >
                  {newAmount <= 0 ? "Enter an amount" : newAmount === currentAmount ? "Same as now" : "Save new amount"}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setPanel("none")} disabled={busy}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}

          <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border)">
            {amountTimeline(source.amounts, source.endPeriod).map((s) => (
              <li key={s.from} className="flex min-h-12 items-center gap-3 px-4 py-2">
                <div className="min-w-0 flex-1">
                  <p className="pb-num text-sm font-medium text-(--text)">{money(s.amountPaise)}</p>
                  <p className="text-xs text-(--muted)">
                    {s.to === null
                      ? `${monthLabel(s.from, locale)} onward`
                      : s.to === s.from
                        ? monthLabel(s.from, locale)
                        : `${monthLabel(s.from, locale)} – ${monthLabel(s.to, locale)}`}
                  </p>
                </div>
                {panel === "amount" && source.amounts.length > 1 ? (
                  <Button
                    type="button"
                    variant={removing === s.from ? "danger" : "ghost"}
                    size="sm"
                    disabled={busy}
                    onClick={() => (removing === s.from ? removeStep.mutate(s.from) : setRemoving(s.from))}
                    aria-label={removing === s.from ? undefined : `Remove the change from ${monthLabel(s.from, locale)}`}
                  >
                    {removing === s.from ? "Remove: changes past months" : "Remove"}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>

        <FormError message={error ?? undefined} />

        {/* Less common actions, opened from the More menu */}
        {panel === "stop" ? (
          <div id="src-panel-stop" className="flex flex-col gap-3 rounded-card border border-(--border) p-4">
            <FormField>
              <Label htmlFor="stop-month">Last month it pays for</Label>
              <MonthSelect id="stop-month" value={endPeriod} onChange={setEndPeriod} current={current} locale={locale} />
              <FormHint>Months up to {monthLabel(endPeriod, locale)} keep their figures.</FormHint>
            </FormField>
            <div className="flex gap-2">
              <Button type="button" disabled={busy} onClick={() => stop.mutate(endPeriod)}>
                Stop it
              </Button>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setPanel("none")}>
                Cancel
              </Button>
            </div>
          </div>
        ) : panel === "delete" ? (
          <div id="src-panel-delete" className="flex flex-col gap-3 rounded-card border border-(--danger)/50 p-4">
            <p className="text-sm text-(--text)">
              Delete {source.name} and every payment recorded for it? Free cash for past months will no longer include it.
              To end it from now on and keep the past, stop it instead.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="danger" disabled={busy} onClick={() => del.mutate()}>
                Delete it
              </Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setPanel("stop")}>
                Stop instead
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

