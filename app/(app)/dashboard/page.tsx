import { fetchHomeSummary } from "@/features/dashboard/queries";
import { HomeHero } from "@/features/dashboard/components/HomeHero";
import { ActionInboxCard } from "@/features/dashboard/components/ActionInboxCard";
import { CategoryGlance } from "@/features/dashboard/components/CategoryGlance";
import { SavingsGlance } from "@/features/dashboard/components/SavingsGlance";
import { DashboardPullToRefresh } from "@/features/dashboard/components/DashboardPullToRefresh";
import { MonthEndWrapUp } from "@/features/dashboard/components/MonthEndWrapUp";
import { homeHero } from "@/features/dashboard/lib/home-hero";
import { ProfileMenu } from "@/components/layout/ProfileMenu";
import { formatCurrency } from "@/lib/format/money";
import { formatDate } from "@/lib/format/date";
import { ensureStarterCategories } from "@/features/categories/actions";
import { RefreshOnMount } from "@/features/shared/components/RefreshOnMount";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  // First run: a brand-new account gets the starter categories so quick log
  // works right away. Idempotent and a no-op (one cached list read) once
  // the user has any category.
  const [data, seeded] = await Promise.all([
    fetchHomeSummary(),
    ensureStarterCategories(),
  ]);

  const hero = homeHero({
    incomePaise: data.monthlyIncomePaise,
    fixedPaise: data.monthlyFixedPaise,
    variablePaise: data.monthlyVariablePaise,
    daysInMonth: data.daysInMonth,
    daysElapsed: data.daysElapsed,
  });

  return (
    <div className="dashboard-pull flex flex-col gap-5">
      {seeded > 0 ? <RefreshOnMount /> : null}
      <DashboardPullToRefresh />
      <MonthEndWrapUp />

      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm text-(--muted)">
            {formatDate(new Date(), data.locale)}
          </p>
          <h1 className="font-display text-3xl tracking-tight text-(--text)">
            Home
          </h1>
        </div>
        <div className="lg:hidden">
          <ProfileMenu />
        </div>
      </header>

      <HomeHero
        currency={data.currency}
        locale={data.locale}
        hero={hero}
        climate={data.spendingClimate}
        fixedPaise={data.monthlyFixedPaise}
        variablePaise={data.monthlyVariablePaise}
      />

      <div className="flex items-baseline justify-between px-1">
        <span className="text-base text-(--muted)">Spent today</span>
        <span className="pb-amount text-lg font-semibold tabular-nums text-(--text)">
          {data.todaySpendPaise > 0
            ? formatCurrency(data.todaySpendPaise, data.currency, data.locale)
            : "Nothing yet"}
        </span>
      </div>

      <ActionInboxCard
        currency={data.currency}
        locale={data.locale}
        statusCounts={data.statusCounts}
        remainingFixedPaise={data.remainingFixedPaise}
        pendingSweep={data.pendingSweep}
        shortfallHint={data.shortfallHint}
        autoDebitNeedsConfirm={data.autoDebitNeedsConfirm}
        savingsGoals={data.savingsGoals}
        savingsBalanceByGoal={data.savingsBalanceByGoal}
      />

      <CategoryGlance currency={data.currency} locale={data.locale} />

      <SavingsGlance
        currency={data.currency}
        locale={data.locale}
        balancePaise={data.savingsBalance}
        thisMonthDeltaPaise={data.savingsThisMonthDeltaPaise}
        goals={data.savingsGoals}
        balanceByGoal={data.savingsBalanceByGoal}
      />
    </div>
  );
}
