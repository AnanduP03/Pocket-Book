"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDownToLine, ChevronDown, Gift, Plus, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Collapse } from "@/components/ui/collapse";
import { EmptyState } from "@/components/ui/empty-state";
import { Switch } from "@/components/ui/switch";
import { NavHeader } from "@/components/layout/BackLink";
import { formatCurrency } from "@/lib/format/money";
import { invalidateFor, qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import {
  fetchIncomeOverview,
  recordSourcePaymentAction,
  setCountExpectedIncomeAction,
  type IncomeOverview,
} from "../actions";
import { paydayFor, type IncomeLedger, type Period, type SourceStatus } from "../lib/ledger";
import { buildIncomeView, groupRows, monthLabel, pastPayLine, payLine, shortDate, type SourceRow } from "../lib/view-model";
import { ONE_OFF_LABELS } from "../lib/labels";
import type { PlainIncomeReceipt, PlainIncomeSource } from "@/db/repositories/income";

// Sheets are closed on first paint: load them after hydration.
const SourceForm = dynamic(() => import("./SourceForm").then((m) => m.SourceForm), { ssr: false });
const OneOffForm = dynamic(() => import("./OneOffForm").then((m) => m.OneOffForm), { ssr: false });
const SourceSheet = dynamic(() => import("./SourceSheet").then((m) => m.SourceSheet), { ssr: false });

type Props = {
  initial: IncomeOverview;
  currency: string;
  locale: string;
  /** Open an add sheet on arrival (from the quick-log link). */
  openAdd?: "regular" | "oneoff" | null;
};

type AddKind = "regular" | "oneoff";

export function IncomeScreen({ initial, currency, locale, openAdd = null }: Props) {
  const queryClient = useQueryClient();
  const money = (p: number) => formatCurrency(p, currency, locale);
  const { data = initial } = useQuery<IncomeOverview>({
    queryKey: qk.income.overview,
    queryFn: fetchIncomeOverview,
    initialData: initial,
  });

  const today = useMemo(() => new Date(data.today), [data.today]);
  const ledger: IncomeLedger = useMemo(
    () => ({
      sources: data.sources,
      receipts: data.receipts.map((r) => ({ ...r, receivedDate: r.receivedDate ? new Date(r.receivedDate) : null })),
      currentPeriod: data.currentPeriod,
      countExpected: data.countExpected,
    }),
    [data],
  );
  const view = useMemo(() => buildIncomeView(ledger, today), [ledger, today]);

  const router = useRouter();
  const [adding, setAddingState] = useState<AddKind | null>(openAdd);
  const setAdding = (k: AddKind | null) => {
    setAddingState(k);
    // Drop ?add= once its sheet closes, so a reload doesn't reopen it.
    if (k === null && openAdd) router.replace("/income", { scroll: false });
  };
  const [editingSource, setEditingSource] = useState<PlainIncomeSource | null>(null);
  const [openSource, setOpenSource] = useState<{ id: string; period: Period } | null>(null);
  const [editingOneOff, setEditingOneOff] = useState<PlainIncomeReceipt | null>(null);
  const [openMonths, setOpenMonths] = useState<Set<Period>>(new Set());

  const sheetSource = openSource ? (data.sources.find((s) => s.id === openSource.id) ?? null) : null;
  const empty = data.sources.length === 0 && data.receipts.length === 0;

  const quickReceive = useMutation({
    mutationFn: (args: { source: PlainIncomeSource; period: Period; amountPaise: number }) => {
      const payday = paydayFor(args.source, args.period);
      return recordSourcePaymentAction({
        sourceId: args.source.id,
        period: args.period,
        status: "received",
        amountPaise: args.amountPaise,
        receivedDate: payday.getTime() <= today.getTime() ? payday : today,
        note: null,
      });
    },
    onSuccess: async (res, args) => {
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      await invalidateFor(queryClient, "income");
      toast.success(
        args.period === view.current
          ? `${args.source.name} received`
          : `${args.source.name} received. It counts toward ${monthLabel(args.period, locale, false)}.`,
        {
        action: { label: "Change", onClick: () => setOpenSource({ id: args.source.id, period: args.period }) },
        },
      );
    },
    onError: () => toast.error("Couldn't save that. Check your connection and try again."),
  });

  const counting = useMutation({
    mutationFn: (on: boolean) => setCountExpectedIncomeAction(on),
    onSuccess: async (res) => {
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      await invalidateFor(queryClient, "income");
    },
    onError: () => toast.error("Couldn't change that. Try again."),
  });

  const addButton = (
    <Button onClick={() => setAdding(data.sources.length === 0 ? "regular" : "oneoff")}>
      <Plus className="h-4 w-4" aria-hidden /> {data.sources.length === 0 ? "Add income" : "Add extra money"}
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <NavHeader
        back={{ href: "/money", label: "Money" }}
        title="Income"
        description="Money coming in: your regular pay and anything extra."
        action={empty ? undefined : addButton}
      />

      {empty ? (
        <EmptyState
          icon={<ArrowDownToLine />}
          title="Add your income"
          description="Start with your salary or anything else that arrives every month. A bonus or a freelance payment goes in as extra money."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => setAdding("regular")}>Add regular income</Button>
              <Button variant="outline" onClick={() => setAdding("oneoff")}>
                Add extra money
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <MonthSummary view={view} locale={locale} money={money} />

          {(() => {
            const groups = groupRows(view.rows);
            const renderRows = (rows: SourceRow[]) => (
              <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
                {rows.map((r) => (
                  <SourceRowItem
                    key={`${r.source.id}:${r.period}`}
                    name={r.source.name}
                    status={r.status}
                    line={payLine(r.status, r.period, locale)}
                    money={money}
                    busy={quickReceive.isPending}
                    onOpen={() => setOpenSource({ id: r.source.id, period: r.period })}
                    onReceive={
                      r.status.kind === "due_today" || r.status.kind === "late"
                        ? () => {
                            const s = data.sources.find((x) => x.id === r.source.id);
                            if (s && "amountPaise" in r.status)
                              quickReceive.mutate({ source: s, period: r.period, amountPaise: r.status.amountPaise });
                          }
                        : undefined
                    }
                  />
                ))}
              </ul>
            );
            const section = (id: string, title: string, rows: SourceRow[], hint?: string) =>
              rows.length > 0 ? (
                <section aria-labelledby={id} className="flex flex-col gap-2">
                  <div className="px-1">
                    <h2 id={id} className="text-sm font-semibold text-(--muted)">
                      {title}
                    </h2>
                    {hint ? <p className="text-xs text-(--muted)">{hint}</p> : null}
                  </div>
                  {renderRows(rows)}
                </section>
              ) : null;
            return (
              <>
                {section("inc-waiting", "Waiting for", groups.waiting, "Past its payday. Mark it received once it's in.")}
                {section("inc-coming", "Coming up", groups.coming)}
                {section("inc-received", "Received", groups.received)}
              </>
            );
          })()}

          <section aria-labelledby="inc-oneoff" className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3 px-1">
              <h2 id="inc-oneoff" className="text-sm font-semibold text-(--muted)">
                Extra money in {monthLabel(view.current, locale, false)}
              </h2>
              <Button variant="ghost" size="sm" onClick={() => setAdding("oneoff")}>
                <Plus className="h-3.5 w-3.5" aria-hidden /> Add
              </Button>
            </div>
            {view.oneOffs.length === 0 ? (
              <p className="px-1 text-sm text-(--muted)">Nothing extra yet. A bonus, a freelance job or interest goes here.</p>
            ) : (
              <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
                {view.oneOffs.map((r) => {
                  const full = data.receipts.find((x) => x.id === r.id);
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => {
                          if (!full) return;
                          // Money back on a loan is managed where the loan lives.
                          if (full.kind === "repayment") router.push("/receivables");
                          else setEditingOneOff(full);
                        }}
                        className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)"
                      >
                        <RowIcon kind="oneoff" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-(--text)">
                            {full?.note || ONE_OFF_LABELS[r.kind as keyof typeof ONE_OFF_LABELS] || "Extra"}
                          </span>
                          <span className="block truncate text-xs text-(--muted)">
                            {ONE_OFF_LABELS[r.kind as keyof typeof ONE_OFF_LABELS] ?? "Extra"}
                            {r.receivedDate ? ` · ${shortDate(r.receivedDate, locale)}` : ""}
                          </span>
                        </span>
                        <span className="pb-num text-sm font-semibold text-(--text)">{money(r.amountPaise)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {view.earlier.length > 0 ? (
            <section aria-labelledby="inc-earlier" className="flex flex-col gap-2">
              <h2 id="inc-earlier" className="px-1 text-sm font-semibold text-(--muted)">
                Earlier
              </h2>
              <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
                {view.earlier.map((g) => {
                  const isOpen = openMonths.has(g.period);
                  const id = `inc-m-${g.period}`;
                  return (
                    <li key={g.period}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={id}
                        onClick={() =>
                          setOpenMonths((prev) => {
                            const next = new Set(prev);
                            if (next.has(g.period)) next.delete(g.period);
                            else next.add(g.period);
                            return next;
                          })
                        }
                        className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-(--text)">{monthLabel(g.period, locale)}</span>
                          {g.income.pendingCounted && g.income.pendingPaise > 0 ? (
                            <span className="block text-xs text-(--warning-text)">
                              Includes {money(g.income.pendingPaise)} not marked received
                            </span>
                          ) : null}
                        </span>
                        <span className="pb-num text-sm text-(--text)">{money(g.income.totalPaise)}</span>
                        <ChevronDown
                          className={cn("h-4 w-4 text-(--muted) transition-transform", isOpen && "rotate-180")}
                          aria-hidden
                        />
                      </button>
                      <Collapse open={isOpen} id={id}>
                        <ul className="border-t border-(--border) bg-(--surface-2)/40">
                          {g.lines.map((l) =>
                            l.type === "source" ? (
                              <li key={l.source.id}>
                                <button
                                  type="button"
                                  onClick={() => setOpenSource({ id: l.source.id, period: g.period })}
                                  className="flex min-h-11 w-full items-center gap-3 px-4 py-2 pl-6 text-left hover:bg-(--surface-2)"
                                >
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm text-(--text)">{l.source.name}</span>
                                    <span className="block text-xs text-(--muted)">{pastPayLine(l.status, g.period, locale, paydayFor(l.source, g.period))}</span>
                                  </span>
                                  <span className="pb-num text-sm text-(--text)">{money(l.amountPaise)}</span>
                                </button>
                              </li>
                            ) : (
                              <li key={l.receipt.id}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const full = data.receipts.find((x) => x.id === l.receipt.id);
                                    if (full) setEditingOneOff(full);
                                  }}
                                  className="flex min-h-11 w-full items-center gap-3 px-4 py-2 pl-6 text-left hover:bg-(--surface-2)"
                                >
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm text-(--text)">
                                      {data.receipts.find((x) => x.id === l.receipt.id)?.note ||
                                        ONE_OFF_LABELS[l.receipt.kind as keyof typeof ONE_OFF_LABELS]}
                                    </span>
                                    <span className="block text-xs text-(--muted)">
                                      {ONE_OFF_LABELS[l.receipt.kind as keyof typeof ONE_OFF_LABELS]}
                                      {l.receipt.receivedDate ? ` · ${shortDate(l.receipt.receivedDate, locale)}` : ""}
                                    </span>
                                  </span>
                                  <span className="pb-num text-sm text-(--text)">{money(l.receipt.amountPaise)}</span>
                                </button>
                              </li>
                            ),
                          )}
                        </ul>
                      </Collapse>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {view.stopped.length > 0 ? (
            <section aria-labelledby="inc-stopped" className="flex flex-col gap-2">
              <h2 id="inc-stopped" className="px-1 text-sm font-semibold text-(--muted)">
                Ended
              </h2>
              <ul className="divide-y divide-(--border) overflow-hidden rounded-card border border-(--border) bg-(--surface)">
                {view.stopped.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setOpenSource({ id: s.id, period: s.endPeriod! })}
                      className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-(--surface-2)"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-(--text)">{s.name}</span>
                        <span className="block text-xs text-(--muted)">Ended after {monthLabel(s.endPeriod!, locale)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {data.sources.length > 0 ? (
            <Card className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-(--text)">Plan with pay that&rsquo;s still to come</p>
                <p className="text-xs text-(--muted)">
                  {data.countExpected
                    ? "On: free cash counts this month's pay from the 1st, before it arrives."
                    : "Off: free cash counts pay only once you mark it received."}
                </p>
              </div>
              <Switch
                checked={data.countExpected}
                onCheckedChange={(on) => counting.mutate(on)}
                disabled={counting.isPending}
                ariaLabel="Plan with pay that's still to come"
              />
            </Card>
          ) : null}
        </>
      )}

      <AddIncomeSheets
        adding={adding}
        setAdding={setAdding}
        currency={currency}
        locale={locale}
        current={data.currentPeriod}
      />
      <SourceForm
        open={editingSource !== null}
        onOpenChange={(o) => !o && setEditingSource(null)}
        currency={currency}
        locale={locale}
        current={data.currentPeriod}
        {...(editingSource ? { source: editingSource } : {})}
      />
      <OneOffForm
        open={editingOneOff !== null}
        onOpenChange={(o) => !o && setEditingOneOff(null)}
        currency={currency}
        locale={locale}
        {...(editingOneOff ? { receipt: editingOneOff } : {})}
      />
      <SourceSheet
        open={openSource !== null && sheetSource !== null}
        onOpenChange={(o) => !o && setOpenSource(null)}
        source={sheetSource}
        period={openSource?.period ?? data.currentPeriod}
        receipts={ledger.receipts.map((r, i) => ({ ...r, note: data.receipts[i]?.note ?? null }))}
        current={data.currentPeriod}
        today={today}
        currency={currency}
        locale={locale}
        onEditDetails={(s) => {
          setOpenSource(null);
          setEditingSource(s);
        }}
      />
    </div>
  );
}

/** The two add flows behind one "Add income" button, with a switch between them. */
function AddIncomeSheets({
  adding,
  setAdding,
  currency,
  locale,
  current,
}: {
  adding: AddKind | null;
  setAdding: (k: AddKind | null) => void;
  currency: string;
  locale: string;
  current: Period;
}) {
  return (
    <>
      <SourceForm
        open={adding === "regular"}
        onOpenChange={(o) => !o && setAdding(null)}
        currency={currency}
        locale={locale}
        current={current}
      />
      <OneOffForm open={adding === "oneoff"} onOpenChange={(o) => !o && setAdding(null)} currency={currency} locale={locale} />
      {adding ? (
        <div className="sr-only" aria-live="polite">
          {adding === "regular" ? "Adding regular income" : "Adding extra money"}
        </div>
      ) : null}
    </>
  );
}

function MonthSummary({
  view,
  locale,
  money,
}: {
  view: ReturnType<typeof buildIncomeView>;
  locale: string;
  money: (p: number) => string;
}) {
  const m = view.month;
  const month = monthLabel(view.current, locale, false);
  const arrived = m.receivedPaise + m.oneOffPaise;
  const whole = arrived + m.pendingPaise;
  const facts: { label: string; value: string }[] = [];
  if (arrived > 0) facts.push({ label: "Already in", value: money(arrived) });
  if (m.pendingPaise > 0) {
    const when = view.nextPayday ? `, next on ${shortDate(view.nextPayday.date, locale)}` : "";
    facts.push({
      label: m.pendingCounted ? `Still to come${when}` : `Still to come${when} (not counted yet)`,
      value: money(m.pendingPaise),
    });
  }
  return (
    <Card padding="lg" className="flex flex-col gap-3">
      <p className="text-sm text-(--muted)">Income for {month}</p>
      <p className="font-display pb-num text-4xl tracking-tight text-(--text) lg:text-5xl">{money(m.totalPaise)}</p>
      {whole > 0 ? (
        <div
          className="h-1.5 overflow-hidden rounded-full bg-(--surface-2)"
          role="img"
          aria-label={`${money(arrived)} of ${money(whole)} is in`}
        >
          <div className="h-full rounded-full bg-(--accent)" style={{ width: `${Math.round((arrived / whole) * 100)}%` }} />
        </div>
      ) : null}
      {facts.length ? (
        <dl className="flex flex-col gap-1 text-sm">
          {facts.map((f) => (
            <div key={f.label} className="flex items-baseline justify-between gap-3">
              <dt className="text-(--muted)">{f.label}</dt>
              <dd className="pb-num text-(--text)">{f.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-(--muted)">Nothing expected for {month}.</p>
      )}
    </Card>
  );
}

function RowIcon({ kind }: { kind: "regular" | "oneoff" }) {
  const Icon = kind === "regular" ? Repeat : Gift;
  return (
    <span aria-hidden className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-tile bg-(--surface-2) text-(--text)">
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}

function SourceRowItem({
  name,
  status,
  line,
  money,
  busy,
  onOpen,
  onReceive,
}: {
  name: string;
  status: SourceStatus;
  line: string;
  money: (p: number) => string;
  busy: boolean;
  onOpen: () => void;
  onReceive?: (() => void) | undefined;
}) {
  const amount =
    status.kind === "received" ? status.amountPaise : status.kind === "skipped" || status.kind === "inactive" ? 0 : status.amountPaise;
  return (
    <li className="flex items-center">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-left hover:bg-(--surface-2) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--ring)"
      >
        <RowIcon kind="regular" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-(--text)">{name}</span>
          <span
            className={cn(
              "block truncate text-xs",
              status.kind === "late" ? "text-(--warning-text)" : status.kind === "received" ? "text-(--success-text)" : "text-(--muted)",
            )}
          >
            {line}
          </span>
        </span>
        <span
          className={cn(
            "pb-num text-sm font-semibold",
            status.kind === "received" ? "text-(--text)" : "text-(--muted)",
          )}
        >
          {money(amount)}
        </span>
      </button>
      {onReceive ? (
        <div className="pr-3">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onReceive}>
            Mark received
          </Button>
        </div>
      ) : null}
    </li>
  );
}
