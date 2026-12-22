import { Card } from "@/components/ui/card";
import { NavHeader } from "@/components/layout/BackLink";
import { formatCurrency } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import type { Report } from "../lib/report";
import { ReportToolbar } from "./ReportToolbar";
import { LogoMark } from "@/components/brand/LogoMark";
import { Wordmark } from "@/components/brand/Wordmark";

type Props = {
  report: Report;
  from: string;
  to: string;
  thisMonth: string;
  currency: string;
  locale: string;
  timeZone: string;
  generatedAt: Date;
  periodLabel: string;
  clamped: boolean;
};

export function ReportView({
  report,
  from,
  to,
  thisMonth,
  currency,
  locale,
  timeZone,
  generatedAt,
  periodLabel,
  clamped,
}: Props) {
  const money = (p: number) => formatCurrency(p, currency, locale);
  const pct = (r: number) =>
    new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(r);
  const t = report.totals;
  const hasPartial = report.months.some((m) => m.partial);
  // Nothing logged in the period: say so instead of a table of ₹0 rows.
  const empty = report.months.every((m) => !m.incomePaise && !m.fixedPaise && !m.variablePaise);
  const th = "py-2 pr-3 text-left font-medium text-(--muted)";
  const td = "pb-num py-2 pr-3 text-right";

  return (
    <div id="pb-report" className="flex flex-col gap-6">
      <div data-print-hide>
        <NavHeader back={{ href: "/dashboard/insights", label: "Insights" }} title="Reports" />
      </div>
      <ReportToolbar
        from={from}
        to={to}
        thisMonth={thisMonth}
        report={report}
        currency={currency}
        generatedAt={generatedAt.toISOString()}
      />

      <header className="flex flex-col gap-1">
        {/* Printed copies carry the brand; on screen the app chrome already does. */}
        <div className="mb-3 hidden items-center gap-2 print:flex">
          <LogoMark className="h-6 w-6" small />
          <Wordmark className="h-4 w-auto" />
        </div>
        <p className="eyebrow text-(--muted)">Financial summary</p>
        <h2 className="font-display text-2xl tracking-tight text-(--text)">{periodLabel}</h2>
        <p className="text-xs text-(--muted)">
          Generated{" "}
          {new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone }).format(generatedAt)}{" "}
          · amounts in {currency}
          {clamped ? " · limited to the most recent 36 months" : ""}
        </p>
      </header>

      {empty ? (
        <Card padding="lg" className="flex flex-col gap-2">
          <p className="text-sm font-medium text-(--text)">Nothing recorded for {periodLabel || "this period"}</p>
          <p className="text-sm text-(--muted)">
            Reports sum up your income, bills and spending by month. Pick a different range above, or log
            something first.
          </p>
        </Card>
      ) : (
      <>
      <Card padding="lg">
        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          {[
            ["Income", t.incomePaise],
            ["Bills", t.fixedPaise],
            ["Spending", t.variablePaise],
            [t.freeCashPaise < 0 ? "Over by" : "Free cash", Math.abs(t.freeCashPaise)],
          ].map(([label, v]) => (
            <div key={label as string}>
              <dt className="text-(--muted)">{label}</dt>
              <dd
                className={cn(
                  "pb-num text-lg font-semibold",
                  label === "Over by" ? "text-(--danger-text)" : "text-(--text)",
                )}
              >
                {money(v as number)}
              </dd>
            </div>
          ))}
        </dl>
        {t.savingsRate !== null ? (
          <p className="mt-3 text-sm text-(--muted)">
            {t.savingsRate >= 0
              ? `${pct(t.savingsRate)} of income was left after bills and spending.`
              : `Outgoings were ${pct(-t.savingsRate)} more than income.`}
          </p>
        ) : null}
      </Card>

      <section className="flex flex-col gap-2">
        <h2 className="eyebrow font-medium text-(--muted)">By month</h2>
        <Card padding="none" className="overflow-x-auto">
          <table className="w-full min-w-[480px] px-4 text-sm">
            <thead className="border-b border-(--border)">
              <tr>
                <th scope="col" className={cn(th, "pl-4")}>Month</th>
                <th scope="col" className={cn(th, "text-right")}>Income</th>
                <th scope="col" className={cn(th, "text-right")}>Bills</th>
                <th scope="col" className={cn(th, "text-right")}>Spending</th>
                <th scope="col" className={cn(th, "pr-4 text-right")}>Free cash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-(--border) text-(--text)">
              {report.months.map((m) => (
                <tr key={m.label}>
                  <th scope="row" className="py-2 pl-4 pr-3 text-left font-normal">
                    {m.label}
                    {m.partial ? <span className="text-(--muted)"> *</span> : null}
                  </th>
                  <td className={td}>{money(m.incomePaise)}</td>
                  <td className={td}>{money(m.fixedPaise)}</td>
                  <td className={td}>{money(m.variablePaise)}</td>
                  <td className={cn(td, "pr-4", m.freeCashPaise < 0 && "text-(--danger-text)")}>
                    {m.freeCashPaise < 0 ? "−" : ""}
                    {money(Math.abs(m.freeCashPaise))}
                  </td>
                </tr>
              ))}
            </tbody>
            {report.months.length > 1 ? (
              <tfoot className="border-t-2 border-(--border) font-semibold text-(--text)">
                <tr>
                  <th scope="row" className="py-2 pl-4 pr-3 text-left">Total</th>
                  <td className={td}>{money(t.incomePaise)}</td>
                  <td className={td}>{money(t.fixedPaise)}</td>
                  <td className={td}>{money(t.variablePaise)}</td>
                  <td className={cn(td, "pr-4", t.freeCashPaise < 0 && "text-(--danger-text)")}>
                    {t.freeCashPaise < 0 ? "−" : ""}
                    {money(Math.abs(t.freeCashPaise))}
                  </td>
                </tr>
              </tfoot>
            ) : null}
          </table>
        </Card>
        {hasPartial ? (
          <p className="text-xs text-(--muted)">
            * This month is in progress: bills include ones still due, spending is so far.
          </p>
        ) : null}
      </section>

      {report.categories.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="eyebrow font-medium text-(--muted)">By category</h2>
          <Card padding="none" className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead className="border-b border-(--border)">
                <tr>
                  <th scope="col" className={cn(th, "pl-4")}>Category</th>
                  <th scope="col" className={cn(th, "text-right")}>Total</th>
                  <th scope="col" className={cn(th, "text-right")}>Share</th>
                  <th scope="col" className={cn(th, "pr-4 text-right")}>A month</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--border) text-(--text)">
                {report.categories.map((c) => (
                  <tr key={c.id}>
                    <th scope="row" className="py-2 pl-4 pr-3 text-left font-normal">
                      {c.name}
                      <span className="text-(--muted)"> · {c.type === "Fixed" ? "bills" : "spending"}</span>
                    </th>
                    <td className={td}>{money(c.totalPaise)}</td>
                    <td className={td}>{pct(c.share)}</td>
                    <td className={cn(td, "pr-4")}>{money(c.monthlyAveragePaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </section>
      ) : null}

      {report.budgets.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="eyebrow font-medium text-(--muted)">Budgets</h2>
          <Card padding="none" className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead className="border-b border-(--border)">
                <tr>
                  <th scope="col" className={cn(th, "pl-4")}>Category</th>
                  <th scope="col" className={cn(th, "text-right")}>Budgeted</th>
                  <th scope="col" className={cn(th, "text-right")}>Spent</th>
                  <th scope="col" className={cn(th, "pr-4 text-right")}>Months over</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--border) text-(--text)">
                {report.budgets.map((b) => (
                  <tr key={b.categoryId}>
                    <th scope="row" className="py-2 pl-4 pr-3 text-left font-normal">{b.name}</th>
                    <td className={td}>{money(b.budgetedPaise)}</td>
                    <td className={cn(td, b.spentPaise > b.budgetedPaise && "text-(--danger-text)")}>
                      {money(b.spentPaise)}
                    </td>
                    <td className={cn(td, "pr-4")}>
                      {b.monthsOver} of {b.monthsBudgeted}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <p className="text-xs text-(--muted)">Monthly budgets only, each month against the budget it had.</p>
        </section>
      ) : null}
      </>
      )}
    </div>
  );
}
