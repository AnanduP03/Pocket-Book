import { Suspense } from "react";
import { fetchHomeSummary } from "@/features/dashboard/queries";
import { BudgetsGlance } from "@/features/budgets/components/BudgetsGlance";
import { CardsGlance } from "@/features/cards/components/CardsGlance";
import { HomeHero } from "@/features/dashboard/components/HomeHero";
import { ActionInboxCard } from "@/features/dashboard/components/ActionInboxCard";
import { CategoryGlance } from "@/features/dashboard/components/CategoryGlance";
import { SavingsGlance } from "@/features/dashboard/components/SavingsGlance";
import { DashboardPullToRefresh } from "@/features/dashboard/components/DashboardPullToRefresh";
import { UpcomingBills } from "@/features/dashboard/components/UpcomingBills";
import { CashFlowCard } from "@/features/dashboard/components/CashFlowCard";
import { RecentSpends } from "@/features/dashboard/components/RecentSpends";
import { AutoSettledToast } from "@/features/fixed/components/AutoSettledToast";
import { MonthEndWrapUp } from "@/features/dashboard/components/MonthEndWrapUp";
import { homeHero } from "@/features/dashboard/lib/home-hero";
import { ProfileMenu } from "@/components/layout/ProfileMenu";
import { SearchButton } from "@/features/search/components/SearchButton";
import { NotificationsBell } from "@/features/notifications/components/NotificationsBell";
import { GettingStarted } from "@/features/onboarding/components/GettingStarted";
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

  // The user's day, not the server's: past midnight in India it is still
  // yesterday (and maybe last month) in UTC.
  const monthName = new Intl.DateTimeFormat(data.locale, {
    month: "long",
    timeZone: "UTC",
  }).format(data.today);

  return (
    <div className="dashboard-pull flex flex-col gap-5">
      {seeded > 0 ? <RefreshOnMount /> : null}
      <AutoSettledToast count={data.autoSettled} />
      <DashboardPullToRefresh />
      <MonthEndWrapUp />

      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm text-(--muted)">
            {formatDate(data.today, data.locale)} &middot; {hero.daysLeft}{" "}
            {hero.daysLeft === 1 ? "day" : "days"} left
          </p>
          <h1 className="font-display text-3xl tracking-tight text-(--text)">
            {monthName}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Suspense fallback={null}>
            <NotificationsBell />
          </Suspense>
          <div className="flex items-center gap-2 lg:hidden">
            <SearchButton />
            <ProfileMenu />
          </div>
        </div>
      </header>

      {/* Phone: one column, in reading priority. Wide screens (xl; at lg the sidebar leaves too little room): the money story
          on the left (hero, cash flow, recent), what needs doing on the
          right. The column wrappers are `display: contents` on phones so
          `order` can interleave their children. */}
      {/* First-run checklist: renders nothing once set up or skipped. */}
      <Suspense fallback={null}>
        <GettingStarted />
      </Suspense>

      {/* Document order is the reading order on every screen: phones show
          one column top to bottom; desktops split it into "now" (left) and
          "trends" (right) without reordering anything. */}
      <div className="flex flex-col gap-5 xl:grid xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start xl:gap-6">
        <div className="flex flex-col gap-5">
          <div>
            <HomeHero
              currency={data.currency}
              locale={data.locale}
              hero={hero}
              climate={data.spendingClimate}
              incomePaise={data.monthlyIncomePaise}
              fixedPaise={data.monthlyFixedPaise}
              variablePaise={data.monthlyVariablePaise}
              todaySpendPaise={data.todaySpendPaise}
            />
          </div>
          <div className="empty:hidden">
            {/* Renders nothing until something is on a card. */}
            <Suspense fallback={null}>
              <CardsGlance />
            </Suspense>
          </div>
          <div className="empty:hidden">
            <ActionInboxCard
              currency={data.currency}
              locale={data.locale}
              statusCounts={data.statusCounts}
              overdueFixedPaise={data.overdueFixedPaise}
              missedPayments={data.missedPayments}
              pendingSweep={data.pendingSweep}
              shortfallHint={data.shortfallHint}
              autoDebitNeedsConfirm={data.autoDebitNeedsConfirm}
              savingsGoals={data.savingsGoals}
              savingsBalanceByGoal={data.savingsBalanceByGoal}
            />
          </div>
          <div className="empty:hidden">
            <UpcomingBills
              bills={data.upcomingBills}
              currency={data.currency}
              locale={data.locale}
            />
          </div>
          <div className="empty:hidden">
            {/* Streams in; renders nothing until the user sets a budget. */}
            <Suspense fallback={null}>
              <BudgetsGlance />
            </Suspense>
          </div>
          <div>
            <CategoryGlance month={data.breakdown} currency={data.currency} locale={data.locale} />
          </div>
        </div>
        <div className="flex flex-col gap-5">
          <div>
            <CashFlowCard
              monthlyTotals={data.monthlyTotals}
              projectedFreeCashPaise={data.projectedFreeCashPaise}
              currency={data.currency}
              locale={data.locale}
            />
          </div>
          <div>
            <RecentSpends
              spends={data.recentSpends}
              categories={data.recentSpendCategories}
              locale={data.locale}
              today={data.today}
            />
          </div>
          <div>
            <SavingsGlance
              currency={data.currency}
              locale={data.locale}
              balancePaise={data.savingsBalance}
              thisMonthDeltaPaise={data.savingsThisMonthDeltaPaise}
              goals={data.savingsGoals}
              balanceByGoal={data.savingsBalanceByGoal}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
