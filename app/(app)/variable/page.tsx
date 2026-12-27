import { ProfileMenu } from "@/components/layout/ProfileMenu";
import { listCategories } from "@/db/repositories/categories";
import {
  listVariableWithCount,
  variableRangeSummary,
} from "@/db/repositories/variable";
import { getSettings } from "@/db/repositories/settings";
import { VariableListView } from "@/features/variable/components/VariableListView";
import { fetchGroups } from "@/features/groups/queries";
import { requireUser } from "@/lib/auth/server";
import { fetchBudgets } from "@/features/budgets/queries";
import type { MonthBudget } from "@/features/variable/components/SpendingSummary";
import {
  endOfMonthUtc,
  startOfMonthUtc,
  todayInTimeZone,
} from "@/lib/format/date";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

export default async function VariablePage() {
  const user = await requireUser();
  // getSettings is request-memoized and the app shell already awaits it, so
  // this resolves immediately and lets the month follow the user's zone.
  const settings = await getSettings(user.id);
  const today = todayInTimeZone(settings.timeZone);
  const monthStart = startOfMonthUtc(today);
  const monthEnd = endOfMonthUtc(today);

  const [categories, page, summary, budgetData, groups] = await Promise.all([
    listCategories(user.id),
    listVariableWithCount(user.id, {
      start: monthStart,
      end: monthEnd,
      limit: PAGE_SIZE,
      skip: 0,
    }),
    variableRangeSummary(user.id, { start: monthStart, end: monthEnd }, today),
    fetchBudgets(user.id),
    fetchGroups(user.id),
  ]);
  // Monthly budgets only: a yearly one doesn't fit a month's breakdown.
  const budgets: Record<string, MonthBudget> = {};
  for (const row of budgetData.rows) {
    if (row.status.period !== "month") continue;
    budgets[row.categoryId] = {
      plannedPaise: row.status.plannedPaise,
      elapsedRatio: row.status.elapsedRatio,
    };
  }

  return (
    <VariableListView
      headerAction={
        <div className="lg:hidden">
          <ProfileMenu />
        </div>
      }
      initial={{
        items: page.items,
        total: page.total,
        page: 1,
        pageSize: PAGE_SIZE,
      }}
      initialSummary={summary}
      initialFilterStart={monthStart}
      initialFilterEnd={monthEnd}
      categories={categories}
      defaultCurrency={settings.defaultCurrency}
      defaultLocale={settings.locale}
      timeZone={settings.timeZone}
      budgets={budgets}
      groupRows={groups.rows}
    />
  );
}
