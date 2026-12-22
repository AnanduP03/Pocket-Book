import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import { fetchLongView } from "../insights-queries";
import { HomeSection } from "./HomeSection";

const PLOT_PX = 96;

/**
 * Two server-rendered charts (plain divs, no chart library):
 * savings balance over twelve months, and this year's everyday spending
 * beside last year's. Each has a legend where there are two series, a
 * native tooltip per column, and a table view for screen readers / exact
 * figures. Missing data renders as gaps or an explanatory empty state,
 * never as zero bars pretending to be data.
 */
export async function LongViewCards() {
  const { savings, yoy, currency, locale } = await fetchLongView();
  const money = (p: number) => formatCurrency(p, currency, locale);
  const hasSavings = savings.some((p) => p.balancePaise !== 0);
  const hasSpend = yoy.thisYtdPaise > 0 || yoy.lastYtdPaise !== null;

  return (
    <>
      {hasSavings ? <SavingsHistory points={savings} money={money} /> : null}
      {hasSpend ? <YearOverYear yoy={yoy} money={money} locale={locale} /> : null}
    </>
  );
}

function SavingsHistory({
  points,
  money,
}: {
  points: Awaited<ReturnType<typeof fetchLongView>>["savings"];
  money: (p: number) => string;
}) {
  const max = Math.max(0, ...points.map((p) => p.balancePaise));
  const min = Math.min(0, ...points.map((p) => p.balancePaise));
  const span = max - min || 1;
  const top = Math.round((max / span) * PLOT_PX);
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const change = last.balancePaise - first.balancePaise;

  return (
    <HomeSection title="Savings over time" link={{ href: "/savings", label: "Savings" }}>
      <Card padding="lg" className="flex flex-col gap-4">
        <div>
          <p className="pb-num font-display text-3xl tracking-tight text-(--text)">
            {money(last.balancePaise)}
          </p>
          <p className="pb-num text-sm text-(--muted)">
            {change === 0
              ? `Same as the end of ${first.label}`
              : `${change > 0 ? "Up" : "Down"} ${money(Math.abs(change))} since the end of ${first.label}`}
          </p>
        </div>
        <figure className="flex flex-col gap-1.5">
          <div aria-hidden className="grid grid-cols-12 gap-0.5">
            {points.map((p, i) => {
              const h = Math.round((Math.abs(p.balancePaise) / span) * PLOT_PX);
              const neg = p.balancePaise < 0;
              return (
                <div
                  key={i}
                  title={`${p.label}${p.partial ? " (today)" : ""}: ${money(p.balancePaise)}`}
                  className="group flex flex-col items-center"
                >
                  <div className="flex w-full items-end justify-center" style={{ height: top }}>
                    {!neg && h > 0 ? (
                      <span
                        className={cn(
                          "pb-bar w-full max-w-6 rounded-t-[4px] bg-(--series-free) group-hover:opacity-80",
                          p.partial && "opacity-60",
                        )}
                        style={{ height: Math.max(2, h) }}
                      />
                    ) : null}
                  </div>
                  <div className="h-px w-full bg-(--control-border)" />
                  <div className="flex w-full items-start justify-center" style={{ height: PLOT_PX - top }}>
                    {neg && h > 0 ? (
                      <span className="pb-bar w-full max-w-6 rounded-b-[4px] bg-(--danger)" style={{ height: Math.max(2, h) }} />
                    ) : null}
                  </div>
                  <span className="mt-1 text-[10px] text-(--muted) min-[400px]:text-caption">
                    {i % 2 === (points.length - 1) % 2 ? p.label.slice(0, 3) : ""}
                  </span>
                </div>
              );
            })}
          </div>
          <figcaption className="text-xs text-(--muted)">
            Balance at the end of each month; the last bar is today.
          </figcaption>
          <TableView
            caption="Savings balance by month"
            head={["Month", "Balance"]}
            rows={points.map((p) => [`${p.label}${p.partial ? " (today)" : ""}`, money(p.balancePaise)])}
          />
        </figure>
      </Card>
    </HomeSection>
  );
}

function YearOverYear({
  yoy,
  money,
  locale,
}: {
  yoy: Awaited<ReturnType<typeof fetchLongView>>["yoy"];
  money: (p: number) => string;
  locale: string;
}) {
  const { points, thisYtdPaise, lastYtdPaise, comparable } = yoy;
  const MIN_MONTHS = 3;
  const max = Math.max(1, ...points.map((p) => Math.max(p.thisYearPaise ?? 0, p.lastYearPaise ?? 0)));
  const ratio =
    comparable.months >= MIN_MONTHS && comparable.lastPaise > 0
      ? comparable.thisPaise / comparable.lastPaise - 1
      : null;
  const over = `over the ${comparable.months} months logged in both years`;
  const pct = (r: number) =>
    new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(Math.abs(r));

  return (
    <HomeSection title="This year vs last">
      <Card padding="lg" className="flex flex-col gap-4">
        <div>
          <p className="text-sm text-(--muted)">Everyday spending, year to date</p>
          <p className="pb-num font-display text-3xl tracking-tight text-(--text)">{money(thisYtdPaise)}</p>
          <p className="pb-num text-sm text-(--muted)">
            {lastYtdPaise === null
              ? "Nothing logged last year to compare with"
              : ratio === null
                ? `Too few months logged in both years to compare (${comparable.months} so far)`
                : Math.abs(ratio) < 0.005
                  ? `About the same as last year, ${over}`
                  : `${pct(ratio)} ${ratio > 0 ? "more" : "less"} than last year, ${over}`}
          </p>
        </div>
        <figure className="flex flex-col gap-2">
          {lastYtdPaise !== null ? (
            <div className="flex gap-4 text-xs text-(--muted)">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-2.5 w-2.5 rounded-xs bg-(--series-variable)" /> This year
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="h-2.5 w-2.5 rounded-xs bg-(--muted) opacity-50" /> Last year
              </span>
            </div>
          ) : null}
          <div aria-hidden className="grid grid-cols-12 gap-1">
            {points.map((p) => (
              <div
                key={p.label}
                title={`${p.label}: ${p.thisYearPaise === null ? "not yet" : money(p.thisYearPaise) + (p.partial ? " so far" : "")}${p.lastYearPaise !== null ? `; last year ${money(p.lastYearPaise)}` : ""}`}
                className="group flex flex-col items-center"
              >
                <div className="flex w-full items-end justify-center gap-[2px]" style={{ height: PLOT_PX }}>
                  {p.lastYearPaise !== null ? (
                    <span
                      className="pb-bar w-1/2 max-w-3 rounded-t-[4px] bg-(--muted) opacity-50 group-hover:opacity-70"
                      style={{ height: p.lastYearPaise > 0 ? Math.max(2, Math.round((p.lastYearPaise / max) * PLOT_PX)) : 0 }}
                    />
                  ) : null}
                  {p.thisYearPaise !== null ? (
                    <span
                      className={cn(
                        "pb-bar w-1/2 max-w-3 rounded-t-[4px] bg-(--series-variable) group-hover:opacity-80",
                        p.partial && "opacity-60",
                      )}
                      style={{ height: p.thisYearPaise > 0 ? Math.max(2, Math.round((p.thisYearPaise / max) * PLOT_PX)) : 0 }}
                    />
                  ) : null}
                </div>
                <div className="h-px w-full bg-(--control-border)" />
                <span className="mt-1 text-[10px] text-(--muted)">{p.label.slice(0, 1)}</span>
              </div>
            ))}
          </div>
          <figcaption className="text-xs text-(--muted)">
            Everyday spending only (bills aren&rsquo;t included). This month so far, shown lighter.
          </figcaption>
          <TableView
            caption="Everyday spending by month"
            head={lastYtdPaise !== null ? ["Month", "This year", "Last year"] : ["Month", "This year"]}
            rows={points.map((p) => [
              p.label,
              p.thisYearPaise === null ? "—" : money(p.thisYearPaise) + (p.partial ? " so far" : ""),
              ...(lastYtdPaise !== null ? [p.lastYearPaise === null ? "—" : money(p.lastYearPaise)] : []),
            ])}
          />
        </figure>
      </Card>
    </HomeSection>
  );
}

/** The exact figures behind a chart, folded away by default. */
function TableView({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) {
  return (
    <details className="text-xs text-(--muted)">
      <summary className="cursor-pointer select-none rounded-xs py-1 hover:text-(--text) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)">
        Show as table
      </summary>
      <table className="pb-num mt-2 w-full text-left">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="py-1 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-(--border) text-(--text)">
          {rows.map((r) => (
            <tr key={r[0]}>
              {r.map((c, i) =>
                i === 0 ? (
                  <th key={i} scope="row" className="py-1 font-normal text-(--muted)">
                    {c}
                  </th>
                ) : (
                  <td key={i} className="py-1">
                    {c}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
