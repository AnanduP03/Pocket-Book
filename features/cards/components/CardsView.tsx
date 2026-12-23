"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { CreditCard, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { NavHeader } from "@/components/layout/BackLink";
import { SectionLabel } from "@/components/layout/SectionLabel";
import { formatCurrency } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import type { CardsPageData } from "../queries";
import type { StatementView } from "../lib/statement";
import { toCardOption, type CardOption } from "../lib/view";

const CardForm = dynamic(() => import("./CardForm").then((m) => m.CardForm), { ssr: false });
const PayStatementSheet = dynamic(() => import("./PayStatementSheet").then((m) => m.PayStatementSheet), {
  ssr: false,
});

type Paying = { card: CardOption; statement: StatementView };

export function CardsView({ data }: { data: CardsPageData }) {
  const [editing, setEditing] = useState<CardOption | "new" | null>(null);
  const [paying, setPaying] = useState<Paying | null>(null);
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
                <dt className="text-(--muted)">On open statements</dt>
                <dd className="pb-amount pb-num text-lg font-semibold text-(--text)">{money(data.openPaise)}</dd>
              </div>
            </dl>
            {data.best && bestName ? (
              <p className="text-xs text-(--muted)">
                Paying by card today? {bestName} gives you the longest to pay: {data.best.days} days.
              </p>
            ) : null}
          </Card>

          {data.cards.map((v) => {
            const shown = v.statements.filter((s, i) => i === 0 || s.status !== "empty");
            return (
              <section key={v.card.id} className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <SectionLabel>{v.card.archived ? `${v.card.name} (removed)` : v.card.name}</SectionLabel>
                  {v.card.archived ? null : (
                    <button
                      type="button"
                      onClick={() => setEditing(toCardOption(v.card))}
                      className="inline-flex min-h-11 items-center gap-1.5 px-1 text-sm text-(--muted) hover:text-(--text)"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                      <span className="sr-only"> {v.card.name}</span>
                    </button>
                  )}
                </div>
                <Card padding="none" className="overflow-hidden">
                  <ul className="divide-y divide-(--border)">
                    {shown.map((s) => (
                      <StatementRow
                        key={s.closesOn.toString()}
                        s={s}
                        money={money}
                        fmt={fmt}
                        onPay={() => setPaying({ card: toCardOption(v.card), statement: s })}
                      />
                    ))}
                  </ul>
                </Card>
              </section>
            );
          })}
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
  money,
  fmt,
  onPay,
}: {
  s: StatementView;
  money: (p: number) => string;
  fmt: (d: Date) => string;
  onPay: () => void;
}) {
  const title = s.status === "open" ? `Closes ${fmt(s.closesOn)}` : `Statement of ${fmt(s.closesOn)}`;
  const detail = (() => {
    switch (s.status) {
      case "open":
        return `So far. Due ${fmt(s.dueOn)}`;
      case "due":
        return s.daysToDue === 0 ? "Due today" : `Due ${fmt(s.dueOn)}, in ${s.daysToDue} day${s.daysToDue === 1 ? "" : "s"}`;
      case "overdue":
        return `Was due ${fmt(s.dueOn)}`;
      case "paid":
        return `Paid ${fmt(s.payment!.paidOn)}`;
      case "paid_late":
        return `Paid ${fmt(s.payment!.paidOn)}, after the due date`;
      default:
        return "Nothing on it";
    }
  })();
  const tone =
    s.status === "overdue" ? "text-(--danger-text)" : s.status === "due" && s.daysToDue <= 3 ? "text-(--warning-text)" : "text-(--muted)";
  const canPay = s.status === "due" || s.status === "overdue";
  const paid = s.status === "paid" || s.status === "paid_late";

  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <CreditCard className="h-4 w-4 shrink-0 text-(--muted)" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-(--text)">{title}</p>
        <p className={cn("text-xs", tone)}>{detail}</p>
      </div>
      <span className="pb-num text-sm font-medium text-(--text)">{money(paid ? s.payment!.amountPaise : s.totalPaise)}</span>
      {canPay ? (
        <Button size="sm" onClick={onPay}>
          Mark paid
        </Button>
      ) : paid ? (
        <Button size="sm" variant="ghost" onClick={onPay}>
          Change
        </Button>
      ) : null}
    </li>
  );
}
