import { fetchReportMonths, REPORT_MAX_MONTHS } from "@/features/reports/queries";
import { buildReport } from "@/features/reports/lib/report";
import { ReportView } from "@/features/reports/components/ReportView";
import type { BudgetEntry } from "@/features/budgets/lib/budget";
import { getSettings } from "@/db/repositories/settings";
import { requireUser } from "@/lib/auth/server";
import { todayInTimeZone } from "@/lib/format/date";

export const dynamic = "force-dynamic";

const YM = /^(\d{4})-(0[1-9]|1[0-2])$/;
const parse = (v: string | string[] | undefined) => {
  const m = typeof v === "string" ? YM.exec(v) : null;
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1)) : null;
};
const ymOf = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  // The user's day: early on 1 January it is still last year in UTC.
  const user = await requireUser();
  const now = todayInTimeZone((await getSettings(user.id)).timeZone);
  let from = parse(sp.from) ?? new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  let to = parse(sp.to) ?? now;
  if (from > to) [from, to] = [to, from];

  const data = await fetchReportMonths(from, to);
  const byCat = new Map<string, BudgetEntry[]>();
  for (const b of data.budgets) {
    const list = byCat.get(b.categoryId) ?? [];
    list.push(b);
    byCat.set(b.categoryId, list);
  }
  const report = buildReport({ months: data.months, categories: data.categories, budgets: byCat });
  const first = data.months[0];
  const last = data.months[data.months.length - 1];
  const fromYm = first ? ymOf(new Date(Date.UTC(first.year, first.month, 1))) : ymOf(data.today);
  const toYm = last ? ymOf(new Date(Date.UTC(last.year, last.month, 1))) : ymOf(data.today);
  const requestedMonths =
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth() + 1;
  const periodLabel =
    first && last
      ? first.label === last.label
        ? first.label
        : `${first.label} – ${last.label}`
      : "";

  return (
    <ReportView
      report={report}
      from={fromYm}
      to={toYm}
      thisMonth={ymOf(data.today)}
      currency={data.currency}
      locale={data.locale}
      timeZone={data.timeZone}
      generatedAt={new Date()}
      periodLabel={periodLabel}
      clamped={requestedMonths > REPORT_MAX_MONTHS}
    />
  );
}
