"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format/money";
import { rangeLabel, priorWindowLabel } from "../lib/range-label";

type Props = {
  totalPaise: number;
  count: number;
  rangeStart: Date | null;
  rangeEnd: Date | null;
  previousPeriodTotalPaise: number | null;
  currency: string;
  locale: string;
  isFetching: boolean;
};

const DAY_MS = 86_400_000;

function daysInRange(start: Date | null, end: Date | null): number {
  if (!start || !end) return 0;
  const s = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()),
  );
  const e = new Date(
    Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()),
  );
  return Math.max(1, Math.round((e.getTime() - s.getTime()) / DAY_MS) + 1);
}

/**
 * Filter-aware summary card for /variable. Big-number range total
 * anchors the card; the right cluster carries count, avg/day, and a
 * vs-previous-period delta pill when a comparable prior window exists.
 *
 * Layout mirrors the (now-removed) VariableAnchorBar's slot so the
 * page's vertical rhythm is preserved through the rework.
 */
export function VariableRangeSummary({
  totalPaise,
  count,
  rangeStart,
  rangeEnd,
  previousPeriodTotalPaise,
  currency,
  locale,
  isFetching,
}: Props) {
  const eyebrow = rangeLabel(rangeStart, rangeEnd, new Date(), locale);
  const days = daysInRange(rangeStart, rangeEnd);
  const avgPerDay =
    count > 0 && days > 0 ? Math.round(totalPaise / days) : null;

  const priorTooltip = priorWindowLabel(rangeStart, rangeEnd, locale);
  const deltaAvailable =
    previousPeriodTotalPaise !== null && previousPeriodTotalPaise > 0;
  const deltaPct = deltaAvailable
    ? ((totalPaise - previousPeriodTotalPaise!) / previousPeriodTotalPaise!) *
      100
    : null;
  const deltaPaise = deltaAvailable
    ? totalPaise - previousPeriodTotalPaise!
    : null;

  return (
    <section
      aria-label="Spending summary"
      aria-live="polite"
      className={cn(
        "rounded-card border border-(--border) bg-(--surface) px-5 py-4 transition-opacity",
        isFetching && "opacity-60",
      )}
    >
      <dl className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="flex flex-col gap-1">
          <dt className="eyebrow text-(--muted)">
            {eyebrow}
          </dt>
          <dd className="font-display text-3xl pb-num tracking-tight text-(--text) sm:text-4xl">
            {formatCurrency(totalPaise, currency, locale)}
          </dd>
        </div>

        {count === 0 ? null : (
          <div className="flex flex-col gap-1 text-sm sm:items-end">
            <dt className="eyebrow text-(--muted)">
              Activity
            </dt>
            <dd className="flex flex-wrap items-baseline gap-x-3 gap-y-1 pb-num text-(--text)">
              <span>
                {count} {count === 1 ? "expense" : "expenses"}
              </span>
              {avgPerDay !== null ? (
                <span className="text-xs font-normal text-(--muted)">
                  {formatCurrency(avgPerDay, currency, locale)}/day
                </span>
              ) : null}
              {deltaPct !== null && deltaPaise !== null ? (
                <DeltaPill
                  deltaPaise={deltaPaise}
                  deltaPct={deltaPct}
                  currency={currency}
                  locale={locale}
                  {...(priorTooltip ? { tooltip: priorTooltip } : {})}
                />
              ) : null}
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}

function DeltaPill({
  deltaPaise,
  deltaPct,
  currency,
  locale,
  tooltip,
}: {
  deltaPaise: number;
  deltaPct: number;
  currency: string;
  locale: string;
  tooltip?: string;
}) {
  if (Math.abs(deltaPct) < 0.5) {
    return (
      <span
        className="inline-flex items-center rounded-full bg-(--surface-2) px-2 py-0.5 text-caption font-medium text-(--muted)"
        title={tooltip ? `On par vs ${tooltip}` : "On par"}
      >
        On par{tooltip ? ` with ${tooltip}` : ""}
      </span>
    );
  }
  const up = deltaPaise > 0;
  const tone = up ? "bg-(--warning)/40" : "bg-(--success)/40";
  const Icon = up ? ArrowUp : ArrowDown;
  const sign = up ? "+" : "−";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-caption font-medium pb-num text-(--text)",
        tone,
      )}
      title={tooltip ? `vs ${tooltip}` : undefined}
    >
      <Icon className="h-2.5 w-2.5" aria-hidden />
      {sign}
      {formatCurrency(Math.abs(deltaPaise), currency, locale)}
      {/* A delta needs its reference point on screen, not only in a hover
          tooltip that phones never show. */}
      {tooltip ? (
        <span className="font-normal">vs {tooltip}</span>
      ) : null}
    </span>
  );
}
