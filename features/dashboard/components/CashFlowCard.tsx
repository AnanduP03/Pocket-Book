import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import { cashFlowModel, formatRate } from "../lib/cash-flow";
import type { MonthlyTotal } from "../queries";
import { HomeSection } from "./HomeSection";

type Props = {
  monthlyTotals: MonthlyTotal[];
  projectedFreeCashPaise: number;
  currency: string;
  locale: string;
};

const BAR_AREA_PX = 72;

/**
 * Six months of free cash (income − bills − spending) as bars around a
 * zero line, plus the savings rate: the share of income left unassigned.
 * Plain divs, no chart library, so Home stays light.
 */
export function CashFlowCard({
  monthlyTotals,
  projectedFreeCashPaise,
  currency,
  locale,
}: Props) {
  const model = cashFlowModel(monthlyTotals, projectedFreeCashPaise);
  const withIncome = model.months.filter((m) => m.incomePaise > 0);
  if (withIncome.length === 0) return null;

  const money = (p: number) => formatCurrency(p, currency, locale);
  const posMax = Math.max(0, ...model.months.map((m) => m.freePaise));
  const negMax = Math.max(0, ...model.months.map((m) => -m.freePaise));
  const span = posMax + negMax || 1;
  const topPx = Math.round((posMax / span) * BAR_AREA_PX);
  const bottomPx = BAR_AREA_PX - topPx;

  const summary = model.months
    .map(
      (m) =>
        `${m.label}${m.partial ? " so far" : ""}: ${m.freePaise < 0 ? "over by " : ""}${money(Math.abs(m.freePaise))}`,
    )
    .join("; ");

  return (
    <HomeSection title="Cash flow" link={{ href: "/dashboard/insights", label: "Insights" }}>
      <Card padding="lg" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <p className="text-sm text-(--muted)">Kept this month</p>
            <p className="pb-num font-display text-3xl tracking-tight text-(--text)">
              {model.projectedRate !== null
                ? formatRate(model.projectedRate, locale)
                : "—"}
              <span className="ml-1.5 font-sans text-sm text-(--muted)">
                of income, at today&rsquo;s pace
              </span>
            </p>
          </div>
          <dl className="flex gap-5 text-sm">
            {model.lastMonthRate !== null ? (
              <div>
                <dt className="text-xs text-(--muted)">Last month</dt>
                <dd className="pb-num font-medium text-(--text)">
                  {formatRate(model.lastMonthRate, locale)}
                </dd>
              </div>
            ) : null}
            {model.averageRate !== null ? (
              <div>
                <dt className="text-xs text-(--muted)">
                  {model.averageMonths === 1 ? "1-month" : `${model.averageMonths}-month`} average
                </dt>
                <dd className="pb-num font-medium text-(--text)">
                  {formatRate(model.averageRate, locale)}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>

        <figure className="flex flex-col gap-1.5">
          <p className="sr-only">Free cash by month. {summary}.</p>
          <div aria-hidden className="grid grid-cols-6 gap-2">
            {model.months.map((m) => {
              const h = Math.round((Math.abs(m.freePaise) / span) * BAR_AREA_PX);
              const neg = m.freePaise < 0;
              return (
                <div key={`${m.label}-${m.partial}`} className="flex flex-col items-center">
                  <div className="flex w-full items-end justify-center" style={{ height: topPx }}>
                    {!neg && h > 0 ? (
                      <span
                        className={cn(
                          "pb-bar w-full max-w-8 rounded-t-[4px] bg-(--series-free)",
                          m.partial && "opacity-50",
                        )}
                        style={{ height: Math.max(2, h) }}
                      />
                    ) : null}
                  </div>
                  <div className="h-px w-full bg-(--control-border)" />
                  <div className="flex w-full items-start justify-center" style={{ height: bottomPx }}>
                    {neg && h > 0 ? (
                      <span
                        className={cn(
                          "pb-bar w-full max-w-8 rounded-b-[4px] bg-(--danger)",
                          m.partial && "opacity-50",
                        )}
                        style={{ height: Math.max(2, h) }}
                      />
                    ) : null}
                  </div>
                  <span className="mt-1 text-caption text-(--muted)">
                    {m.partial ? "Now" : m.label}
                  </span>
                </div>
              );
            })}
          </div>
          <figcaption className="text-xs text-(--muted)">
            Free cash each month: income − bills − spending. This month so far.
          </figcaption>
        </figure>
      </Card>
    </HomeSection>
  );
}
