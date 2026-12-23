import { todayInTimeZone } from "@/lib/format/date";
import Link from "next/link";
import { ChartColumn, CreditCard, HandCoins, PiggyBank, ArrowDownToLine, Settings, Tags, Target, FileText } from "lucide-react";
import { awaitingAmount } from "@/features/cards/lib/statement";
import { fetchCards } from "@/features/cards/queries";
import { fetchBudgets } from "@/features/budgets/queries";
import { PageHeader } from "@/components/layout/PageHeader";
import { ProfileMenu } from "@/components/layout/ProfileMenu";
import { SearchButton } from "@/features/search/components/SearchButton";
import { loadIncomeLedger } from "@/db/repositories/income";
import { buildIncomeView, groupRows, payLine, shortDate } from "@/features/income/lib/view-model";
import { MoneySection, type SectionItem } from "@/features/money/components/MoneySection";
import { layoutMoney, PREVIEW_ROWS } from "@/features/money/lib/layout";
import { deriveStatus, isOverdue, outstandingPaise } from "@/features/receivables/lib/status";
import { TYPE_LABELS } from "@/features/receivables/lib/labels";
import {
  listReceivables,
  sumRecoveredByReceivable,
} from "@/db/repositories/receivables";
import { getSavingsBalance, getSavingsBalanceByGoal } from "@/db/repositories/savings";
import { getSettings } from "@/db/repositories/settings";
import { receivablesSummary } from "@/features/receivables/lib/summary";
import { formatCurrency } from "@/lib/format/money";
import { requireUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function MoneyPage() {
  const user = await requireUser();
  const settings = await getSettings(user.id);
  const today = todayInTimeZone(settings.timeZone);
  const [income, savings, byGoal, receivables, recovered, budgets, cards] = await Promise.all([
    loadIncomeNow(user.id, today),
    getSavingsBalance(user.id),
    getSavingsBalanceByGoal(user.id),
    listReceivables(user.id),
    sumRecoveredByReceivable(user.id),
    fetchBudgets(user.id),
    fetchCards(user.id),
  ]);
  const owed = receivablesSummary(receivables, recovered, today);
  const money = (p: number) => formatCurrency(p, settings.defaultCurrency, settings.locale);
  const loc = settings.locale;
  const monthName = new Intl.DateTimeFormat(loc, { month: "long", timeZone: "UTC" }).format(today);

  // Income: what needs marking first, then what's coming, then what came.
  const incomeItems: SectionItem[] = [...income.groups.waiting, ...income.groups.coming, ...income.groups.received].map(
    (r) => ({
      key: `${r.source.id}:${r.period}`,
      title: r.source.name,
      detail: payLine(r.status, r.period, loc),
      amount: money("amountPaise" in r.status ? r.status.amountPaise : 0),
      tone: r.status.kind === "late" || r.status.kind === "due_today" ? "warn" : undefined,
    }),
  );

  // Savings: each goal against its target.
  const goalItems: SectionItem[] = settings.savingsGoals.map((g) => {
    const saved = byGoal.get(g.id) ?? 0;
    return {
      key: g.id,
      title: g.name,
      detail: saved >= g.amountPaise ? "Reached" : `${money(Math.max(0, g.amountPaise - saved))} to go`,
      amount: `${money(saved)} of ${money(g.amountPaise)}`,
      progress: g.amountPaise > 0 ? saved / g.amountPaise : 0,
    };
  });

  // Owed to you: overdue first, then by the date it's due back.
  const open = receivables
    .map((r) => {
      const rec = recovered.get(r.id) ?? 0;
      const status = deriveStatus(r.principalPaise, rec, r.writtenOff);
      return { r, rec, status, overdue: isOverdue(r.expectedReturnDate, status, today) };
    })
    .filter((x) => x.status !== "settled" && x.status !== "written_off")
    .sort(
      (a, b) =>
        Number(b.overdue) - Number(a.overdue) ||
        (a.r.expectedReturnDate?.getTime() ?? Infinity) - (b.r.expectedReturnDate?.getTime() ?? Infinity),
    );
  const owedItems: SectionItem[] = open.map(({ r, rec, overdue }) => ({
    key: r.id,
    title: r.counterparty,
    detail: [
      r.purpose || TYPE_LABELS[r.type],
      r.expectedReturnDate
        ? `${overdue ? "was due" : "due"} ${shortDate(r.expectedReturnDate, loc)}`
        : null,
      rec > 0 ? `${money(rec)} repaid` : null,
    ]
      .filter(Boolean)
      .join(", "),
    amount: money(outstandingPaise(r.principalPaise, rec)),
    tone: overdue ? "danger" : undefined,
  }));

  // Budgets: the categories closest to (or past) their limit.
  const catName = new Map(budgets.categories.map((c) => [c.id, c.name]));
  const budgetItems: SectionItem[] = [...budgets.rows]
    .sort((a, b) => (b.status.usedRatio ?? 0) - (a.status.usedRatio ?? 0))
    .map((b) => {
      const st = b.status;
      const over = st.remainingPaise < 0;
      return {
        key: b.categoryId,
        title: catName.get(b.categoryId) ?? "Category",
        detail: over
          ? `${money(-st.remainingPaise)} over`
          : `${money(st.remainingPaise)} left${st.period === "year" ? " this year" : ""}`,
        amount: `${money(st.spentPaise)} of ${money(st.plannedPaise)}`,
        progress: st.usedRatio ?? 0,
        tone: over ? "danger" : (st.usedRatio ?? 0) >= 0.85 ? "warn" : undefined,
      };
    });

  // Cards: what's due soonest first, then what's still building up.
  const shortDay = (d: Date) => shortDate(d, loc);
  const cardItems: SectionItem[] = cards.cards
    .map((v) => {
      const owed = v.statements.filter((s) => s.status === "due" || s.status === "overdue");
      const next = owed.at(-1);
      const waiting = next || v.card.archived ? null : awaitingAmount(v.statements);
      const overdue = owed.some((s) => s.status === "overdue");
      return {
        sort: (next ?? waiting)?.dueOn.getTime() ?? Infinity,
        item: {
          key: v.card.id,
          title: v.card.name,
          detail: next
            ? overdue
              ? `was due ${shortDay(next.dueOn)}`
              : `due ${shortDay(next.dueOn)}`
            : waiting
              ? `bill due ${shortDay(waiting.dueOn)}, amount not entered`
              : `${money(v.openPaise)} so far, closes ${shortDay(v.statements[0]!.closesOn)}`,
          amount: next ? money(v.unpaidPaise) : waiting ? "Enter amount" : "Nothing due",
          tone: overdue ? "danger" : next && next.daysToDue <= 3 ? "warn" : undefined,
        } satisfies SectionItem,
      };
    })
    .sort((a, b) => a.sort - b.sort)
    .map((x) => x.item);

  const left = budgets.monthly.remainingPaise;
  const sections = [
    {
      href: "/income",
      title: "Income",
      icon: ArrowDownToLine,
      total: income.hasAny ? money(income.month.totalPaise) : null,
      caption: `for ${monthName}`,
      items: incomeItems,
      empty: { text: "Add your salary or anything else that comes in every month.", action: "Add income" },
    },
    {
      href: "/budgets",
      title: "Budgets",
      icon: Target,
      total: budgets.monthly.plannedPaise > 0 ? money(Math.abs(left)) : null,
      caption: left < 0 ? "over this month" : "left this month",
      items: budgetItems,
      empty: { text: "Set a limit for a category and see how much is left as you spend.", action: "Set a budget" },
    },
    {
      href: "/cards",
      title: "Cards",
      icon: CreditCard,
      total: cards.cards.length > 0 ? money(cards.unpaidPaise) : null,
      caption: "to pay now",
      items: cardItems,
      empty: { text: "Add your credit cards to see what's on each bill and when it's due.", action: "Add a card" },
    },
    {
      href: "/savings",
      title: "Savings",
      icon: PiggyBank,
      total: savings > 0 || goalItems.length > 0 ? money(savings) : null,
      caption: "saved",
      items: goalItems,
      empty: {
        text: savings > 0 ? "Give your savings a goal to see how close you are." : "Set money aside and give it a goal.",
        action: savings > 0 ? "Add a goal" : "Start saving",
      },
    },
    {
      href: "/receivables",
      title: "Owed to you",
      icon: HandCoins,
      total: owed.activeCount > 0 ? money(owed.outstandingPaise) : null,
      caption: "to come back",
      items: owedItems,
      empty: { text: "Nobody owes you anything. Lent money or paid a deposit?", action: "Keep track of it" },
    },
  ] as const;
  const layout = layoutMoney(
    sections.map((s) => ({
      items: s.items.length,
      hasBars: s.items.some((it) => it.progress !== undefined),
      hasTotal: s.total !== null,
    })),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Money"
        description="What comes in, what you keep, and what you're owed."
        action={
          <div className="flex items-center gap-2 lg:hidden">
            <SearchButton />
            <ProfileMenu />
          </div>
        }
      />

      {/* Phones: one column in this order. Wide: the same order in two
          columns that end level (features/money/lib/layout.ts). */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2">
        {[sections.slice(0, layout.splitAt), sections.slice(layout.splitAt)].map((column, c) => (
          <div key={c} className="flex min-w-0 flex-col gap-4">
            {column.map((s, i) => (
              <MoneySection
                key={s.href}
                href={s.href}
                title={s.title}
                icon={s.icon}
                total={s.total}
                caption={s.caption}
                items={s.items}
                rows={PREVIEW_ROWS}
                wideRows={layout.rows[c === 0 ? i : layout.splitAt + i]!}
                empty={s.empty}
              />
            ))}
          </div>
        ))}
      </div>

      <nav aria-label="More" className="flex flex-wrap gap-2 lg:hidden">
        <Link href="/dashboard/insights" className={moreLink}>
          <ChartColumn className="h-4 w-4" aria-hidden /> Insights
        </Link>
        <Link href="/reports" className={moreLink}>
          <FileText className="h-4 w-4" aria-hidden /> Reports
        </Link>
        <Link href="/categories" className={moreLink}>
          <Tags className="h-4 w-4" aria-hidden /> Categories
        </Link>
        <Link href="/settings" className={moreLink}>
          <Settings className="h-4 w-4" aria-hidden /> Settings
        </Link>
      </nav>
    </div>
  );
}

const moreLink =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-(--border) px-4 text-sm text-(--muted) transition-colors hover:text-(--text)";

async function loadIncomeNow(userId: string, today: Date) {
  // The current month is resolved inside the ledger from the user's time zone;
  // load a window around now wide enough to contain it.
  const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 2, 1));
  const ledger = await loadIncomeLedger(userId, start, end);
  const view = buildIncomeView(ledger, today, 0);
  return {
    hasAny: ledger.sources.length > 0 || ledger.receipts.length > 0,
    month: view.month,
    groups: groupRows(view.rows),
    nextPayday: view.nextPayday,
  };
}
