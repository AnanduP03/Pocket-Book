import { todayInTimeZone } from "@/lib/format/date";
import Link from "next/link";
import { ChartColumn, ChevronRight, HandCoins, PiggyBank, ArrowDownToLine, Settings, Tags, Target, FileText } from "lucide-react";
import { fetchBudgets } from "@/features/budgets/queries";
import { PageHeader } from "@/components/layout/PageHeader";
import { ProfileMenu } from "@/components/layout/ProfileMenu";
import { SearchButton } from "@/features/search/components/SearchButton";
import { loadIncomeLedger } from "@/db/repositories/income";
import { monthIncome } from "@/features/income/lib/ledger";
import {
  listReceivables,
  sumRecoveredByReceivable,
} from "@/db/repositories/receivables";
import { getSavingsBalance } from "@/db/repositories/savings";
import { getSettings } from "@/db/repositories/settings";
import { receivablesSummary } from "@/features/receivables/lib/summary";
import { formatCurrency } from "@/lib/format/money";
import { requireUser } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

type Row = {
  href: string;
  title: string;
  sub: string;
  value: string;
  icon: typeof PiggyBank;
};

export default async function MoneyPage() {
  const user = await requireUser();
  const [settings, income, savings, receivables, recovered, budgets] = await Promise.all([
    getSettings(user.id),
    loadIncomeLedgerNow(user.id),
    getSavingsBalance(user.id),
    listReceivables(user.id),
    sumRecoveredByReceivable(user.id),
    fetchBudgets(user.id),
  ]);
  const owed = receivablesSummary(
    receivables,
    recovered,
    todayInTimeZone(settings.timeZone),
  );
  const money = (p: number) =>
    formatCurrency(p, settings.defaultCurrency, settings.locale);

  const rows: Row[] = [
    {
      href: "/income",
      title: "Income",
      sub: incomeSub(income, money),
      value: income.hasAny ? money(income.month.totalPaise) : "—",
      icon: ArrowDownToLine,
    },
    {
      href: "/savings",
      title: "Savings",
      sub:
        settings.savingsGoals.length === 0
          ? "No goals yet"
          : `${settings.savingsGoals.length} ${settings.savingsGoals.length === 1 ? "goal" : "goals"}`,
      value: money(savings),
      icon: PiggyBank,
    },
    {
      href: "/receivables",
      title: "Owed to you",
      sub:
        owed.activeCount === 0
          ? "Nothing outstanding"
          : `${owed.activeCount} open${owed.overdueCount > 0 ? ` · ${owed.overdueCount} overdue` : ""}`,
      value: money(owed.outstandingPaise),
      icon: HandCoins,
    },
    {
      href: "/budgets",
      title: "Budgets",
      sub:
        budgets.rows.length === 0
          ? "None set"
          : budgets.monthly.remainingPaise < 0
            ? "Over this month"
            : budgets.monthly.plannedPaise > 0
              ? "Left this month"
              : `${budgets.rows.length} yearly`,
      value:
        budgets.monthly.plannedPaise > 0
          ? money(Math.abs(budgets.monthly.remainingPaise))
          : "—",
      icon: Target,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Money"
        description="Income, savings, budgets and what others owe you."
        action={
          <div className="flex items-center gap-2 lg:hidden">
            <SearchButton />
            <ProfileMenu />
          </div>
        }
      />

      <ul className="flex flex-col gap-3">
        {rows.map(({ href, title, sub, value, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className="flex min-h-16 items-center gap-4 rounded-card border border-(--border) bg-(--surface) px-4 py-3 transition-colors hover:bg-(--surface-2)/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
            >
              <span
                aria-hidden
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-(--accent)/30"
              >
                <Icon className="h-5 w-5 text-(--text)" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-(--text)">
                  {title}
                </span>
                <span className="block truncate text-sm text-(--muted)">{sub}</span>
              </span>
              <span className="pb-amount text-lg font-semibold pb-num text-(--text)">
                {value}
              </span>
              <ChevronRight className="h-4 w-4 text-(--muted)" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>

      {/* Phone only (the desktop sidebar lists these). Insights had no
          entry point on a phone except a link inside a Home card. */}
      <div className="flex flex-wrap gap-2 lg:hidden">
        <Link
          href="/dashboard/insights"
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-(--border) px-4 text-sm text-(--muted)"
        >
          <ChartColumn className="h-4 w-4" aria-hidden /> Insights
        </Link>
        <Link
          href="/reports"
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-(--border) px-4 text-sm text-(--muted)"
        >
          <FileText className="h-4 w-4" aria-hidden /> Reports
        </Link>
        <Link
          href="/categories"
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-(--border) px-4 text-sm text-(--muted)"
        >
          <Tags className="h-4 w-4" aria-hidden /> Categories
        </Link>
        <Link
          href="/settings"
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-(--border) px-4 text-sm text-(--muted)"
        >
          <Settings className="h-4 w-4" aria-hidden /> Settings
        </Link>
      </div>
    </div>
  );
}

async function loadIncomeLedgerNow(userId: string) {
  // The current month is resolved inside the ledger from the user's time zone;
  // load a window around now wide enough to contain it.
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 1));
  const ledger = await loadIncomeLedger(userId, start, end);
  return {
    hasAny: ledger.sources.length > 0 || ledger.receipts.length > 0,
    month: monthIncome(ledger, ledger.currentPeriod),
  };
}

function incomeSub(
  income: Awaited<ReturnType<typeof loadIncomeLedgerNow>>,
  money: (p: number) => string,
): string {
  if (!income.hasAny) return "Add your salary";
  const m = income.month;
  const arrived = m.receivedPaise + m.oneOffPaise;
  if (m.pendingPaise === 0) return arrived > 0 ? "All in this month" : "This month";
  return `${money(arrived)} of ${money(arrived + m.pendingPaise)} in`;
}
