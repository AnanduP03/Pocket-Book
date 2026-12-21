import { fetchHomeSummary } from "@/features/dashboard/queries";
import { HomeHero } from "@/features/dashboard/components/HomeHero";
import { ActionInboxCard } from "@/features/dashboard/components/ActionInboxCard";
import { CategoryGlance } from "@/features/dashboard/components/CategoryGlance";
import { SavingsGlance } from "@/features/dashboard/components/SavingsGlance";
import { DashboardPullToRefresh } from "@/features/dashboard/components/DashboardPullToRefresh";
import { UpcomingBills } from "@/features/dashboard/components/UpcomingBills";
import { AutoSettledToast } from "@/features/fixed/components/AutoSettledToast";
import { MonthEndWrapUp } from "@/features/dashboard/components/MonthEndWrapUp";
import { homeHero } from "@/features/dashboard/lib/home-hero";
import { ProfileMenu } from "@/components/layout/ProfileMenu";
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

  const monthName = new Intl.DateTimeFormat(data.locale, {
    month: "long",
  }).format(new Date());

  return (
    <div className="dashboard-pull flex flex-col gap-5">
      {seeded > 0 ? <RefreshOnMount /> : null}
      <AutoSettledToast count={data.autoSettled} />
      <DashboardPullToRefresh />
      <MonthEndWrapUp />

      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm text-(--muted)">
            {formatDate(new Date(), data.locale)} &middot; {hero.daysLeft}{" "}
            {hero.daysLeft === 1 ? "day" : "days"} left
          </p>
          <h1 className="font-display text-3xl tracking-tight text-(--text)">
            {monthName}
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
        todaySpendPaise={data.todaySpendPaise}
      />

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

      <UpcomingBills
        bills={data.upcomingBills}
        currency={data.currency}
        locale={data.locale}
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
