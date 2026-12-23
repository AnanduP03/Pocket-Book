"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { CreditCard, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { NavHeader } from "@/components/layout/BackLink";
import { formatCurrency } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import type { CardsPageData } from "../queries";
import { statementsToShow, type StatementView } from "../lib/statement";
import { toCardOption, type CardOption } from "../lib/view";

const CardForm = dynamic(() => import("./CardForm").then((m) => m.CardForm), { ssr: false });
const PayStatementSheet = dynamic(() => import("./PayStatementSheet").then((m) => m.PayStatementSheet), {
  ssr: false,
});

const BillAmountSheet = dynamic(() => import("./BillAmountSheet").then((m) => m.BillAmountSheet), { ssr: false });

type Paying = { card: CardOption; statement: StatementView };

export function CardsView({ data }: { data: CardsPageData }) {
  const [editing, setEditing] = useState<CardOption | "new" | null>(null);
  const [paying, setPaying] = useState<Paying | null>(null);
  const [billing, setBilling] = useState<Paying | null>(null);
  const money = (p: number) => formatCurrency(p, data.currency, data.locale);
  const fmt = (d: Date) =>
    new Intl.DateTimeFormat(data.locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(d));
  const bestName = data.best ? data.cards.find((c) => c.card.id === data.best!.cardId)?.card.name : null;

  return (
    <div className="flex flex-col gap-6">
      <NavHeader
        back={{ href: "/money", label: "Money" }}
        title="Cards"
        description="What's on each credit card and when it's due. Spending still counts in the month you spend it."
        action={
          data.cards.length > 0 ? (
            <Button variant="outline" size="sm" onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" aria-hidden /> Add card
            </Button>
          ) : null
        }
      />

      {data.cards.length === 0 ? (
        <Card dashed className="flex flex-col items-start gap-3 text-sm text-(--muted)">
          <p>
            Add your credit cards to see each statement build up, get reminded before it&apos;s due, and mark it paid.
            Then pick the card under &quot;Paid with&quot; when you log.
          </p>
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" aria-hidden /> Add a card
          </Button>
        </Card>
      ) : (
        <>
          <Card padding="lg" className="flex flex-col gap-3">
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <dt className="text-(--muted)">To pay now</dt>
                <dd className="pb-amount pb-num text-lg font-semibold text-(--text)">{money(data.unpaidPaise)}</dd>
              </div>
              <div>
                <dt className="text-(--muted)">Not billed yet</dt>
                <dd className="pb-amount pb-num text-lg font-semibold text-(--text)">{money(data.openPaise)}</dd>
              </div>
            </dl>
            {data.awaitingAmount > 0 ? (
              <p className="text-xs text-(--warning-text)">
                {data.awaitingAmount === 1 ? "1 bill has" : `${data.awaitingAmount} bills have`} no amount yet, so{" "}
                {data.awaitingAmount === 1 ? "it isn't" : "they aren't"} counted here.
              </p>
            ) : null}
            {data.best && bestName ? (
              <p className="text-xs text-(--muted)">
                Paying by card today? {bestName} gives you the longest to pay: {data.best.days} days.
              </p>
            ) : null}
          </Card>

          <Card padding="none" className="overflow-hidden">
            <ul className="divide-y divide-(--border)">
              {data.cards.map((v) => (
                <li key={v.card.id} className="px-4 pb-3 pt-1.5">
                  <div className="flex min-h-11 items-center justify-between gap-3">
                    <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-(--text)">
                      <CreditCard className="h-4 w-4 shrink-0 text-(--muted)" aria-hidden />
                      <span className="truncate">{v.card.archived ? `${v.card.name} (removed)` : v.card.name}</span>
                    </h2>
                    {v.card.archived ? null : (
                      <button
                        type="button"
                        onClick={() => setEditing(toCardOption(v.card))}
                        className="-mr-1 inline-flex min-h-11 shrink-0 items-center gap-1.5 px-1 text-sm text-(--muted) hover:text-(--text)"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                        <span className="sr-only"> {v.card.name}</span>
                      </button>
                    )}
                  </div>
                  <ul className="flex flex-col">
                    {statementsToShow(v.statements).map((s) => (
                      <StatementRow
                        key={s.closesOn.toString()}
                        s={s}
                        cardName={v.card.name}
                        money={money}
                        fmt={fmt}
                        onPay={() => setPaying({ card: toCardOption(v.card), statement: s })}
                        onAmount={() => setBilling({ card: toCardOption(v.card), statement: s })}
                      />
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}

      {editing ? (
        <CardForm
          key={editing === "new" ? "new" : editing.id}
          open
          onOpenChange={(o) => !o && setEditing(null)}
          card={editing === "new" ? undefined : editing}
        />
      ) : null}
      {billing ? (
        <BillAmountSheet
          key={`${billing.card.id}:${billing.statement.closesOn.toString()}`}
          open
          onOpenChange={(o) => !o && setBilling(null)}
          cardId={billing.card.id}
          cardName={billing.card.name}
          statement={billing.statement}
          currency={data.currency}
          locale={data.locale}
        />
      ) : null}
      {paying ? (
        <PayStatementSheet
          key={`${paying.card.id}:${paying.statement.closesOn.toString()}`}
          open
          onOpenChange={(o) => !o && setPaying(null)}
          cardId={paying.card.id}
          cardName={paying.card.name}
          statement={paying.statement}
          today={new Date(data.today)}
          currency={data.currency}
          locale={data.locale}
        />
      ) : null}
    </div>
  );
}

function StatementRow({
  s,
  cardName,
  money,
  fmt,
  onPay,
  onAmount,
}: {
  s: StatementView;
  cardName: string;
  money: (p: number) => string;
  fmt: (d: Date) => string;
  onPay: () => void;
  onAmount: () => void;
}) {
  const inDays = s.daysToDue === 0 ? "Due today" : `Due ${fmt(s.dueOn)}, in ${s.daysToDue} day${s.daysToDue === 1 ? "" : "s"}`;
  const detail = (() => {
    switch (s.status) {
      case "open":
        return `Closes ${fmt(s.closesOn)}, due ${fmt(s.dueOn)}`;
      case "due":
        return inDays;
      case "overdue":
        return `Was due ${fmt(s.dueOn)}`;
      case "paid":
        return `Paid ${fmt(s.payment!.paidOn)}`;
      case "paid_late":
        return `Paid ${fmt(s.payment!.paidOn)}, after the due date`;
      case "unknown":
        return s.daysToDue < 0 ? `Was due ${fmt(s.dueOn)}. No amount entered` : inDays;
      default:
        return "Nothing to pay";
    }
  })();
  const soon = (s.status === "due" || s.status === "unknown") && s.daysToDue >= 0 && s.daysToDue <= 3;
  const tone = s.status === "overdue" ? "text-(--danger-text)" : soon ? "text-(--warning-text)" : "text-(--muted)";
  const owed = s.status === "due" || s.status === "overdue";
  const paid = s.status === "paid" || s.status === "paid_late";
  const which = `${cardName}, bill of ${fmt(s.closesOn)}`;

  return (
    <li className="flex min-h-14 items-center gap-3 py-1.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm text-(--text)">{s.status === "open" ? "So far" : `Bill of ${fmt(s.closesOn)}`}</p>
        <p className={cn("text-xs", tone)}>{detail}</p>
      </div>
      {s.status === "unknown" ? (
        <Button size="sm" variant="outline" onClick={onAmount}>
          Enter amount<span className="sr-only"> for {which}</span>
        </Button>
      ) : owed || s.status === "empty" ? (
        <button
          type="button"
          onClick={onAmount}
          aria-label={`Change the amount, ${money(s.totalPaise)}, for ${which}`}
          className="pb-amount pb-num inline-flex min-h-11 items-center text-sm font-medium text-(--text) underline decoration-(--muted) decoration-dotted underline-offset-4"
        >
          {money(s.totalPaise)}
        </button>
      ) : (
        <span className="pb-amount pb-num text-sm font-medium text-(--text)">
          {money(paid ? s.payment!.amountPaise : s.totalPaise)}
        </span>
      )}
      {owed ? (
        <Button size="sm" onClick={onPay}>
          Mark paid<span className="sr-only">: {which}</span>
        </Button>
      ) : paid ? (
        <Button size="sm" variant="ghost" onClick={onPay}>
          Change<span className="sr-only"> payment for {which}</span>
        </Button>
      ) : null}
    </li>
  );
}
