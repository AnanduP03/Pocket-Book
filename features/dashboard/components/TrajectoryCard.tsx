"use client";

import { useMemo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCurrency } from "@/lib/format/money";
import { buildForecast } from "../lib/forecast-cone";
import type { MonthlyTotal } from "../queries";

type Props = {
  monthlyTotals: MonthlyTotal[];
  currency: string;
  locale: string;
};

type Point = {
  label: string;
  /** null on forecast months, so the actual series stop at the current
   *  month instead of falling to ₹0 (which reads as spending collapsing). */
  fixed: number | null;
  variable: number | null;
  income: number | null;
  spend: number | null;
  /** The current month: only partly over, so its totals are "so far". */
  isPartial?: boolean;
  /** Range tuple [low, high] used by recharts to draw a band. Only set
   *  on forecast months; historical months omit it so the band only
   *  shows on the right side of the chart. */
  forecastBand?: [number, number];
  forecastMean?: number;
  forecastIncome?: number;
  forecastLow?: number;
  forecastHigh?: number;
  isForecast?: boolean;
};

type TipPayload = {
  payload: Point;
};

function ChartTooltip({
  active,
  payload,
  currency,
  locale,
}: {
  active?: boolean;
  payload?: TipPayload[];
  currency: string;
  locale: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const p = payload[0]?.payload;
  if (!p) return null;
  if (p.isForecast) {
    return (
      <div className="rounded-input border border-(--border) bg-(--surface) px-3 py-2 shadow-sheet">
        <p className="text-xs font-medium text-(--text)">{p.label} · forecast</p>
        <ul className="mt-1.5 flex flex-col gap-0.5 text-xs">
          <li className="flex items-center justify-between gap-3 pb-num">
            <span className="text-(--muted)">Likely spend</span>
            <span className="text-(--text)">
              {formatCurrency(p.forecastMean ?? 0, currency, locale)}
            </span>
          </li>
          <li className="flex items-center justify-between gap-3 pb-num">
            <span className="text-(--muted)">Range</span>
            <span className="text-(--text)">
              {formatCurrency(p.forecastLow ?? 0, currency, locale)}–
              {formatCurrency(p.forecastHigh ?? 0, currency, locale)}
            </span>
          </li>
          <li className="flex items-center justify-between gap-3 pb-num">
            <span className="text-(--muted)">Income</span>
            <span className="text-(--text)">
              {formatCurrency(p.forecastIncome ?? 0, currency, locale)}
            </span>
          </li>
        </ul>
      </div>
    );
  }
  return (
    <div className="rounded-input border border-(--border) bg-(--surface) px-3 py-2 shadow-sheet">
      <p className="text-xs font-medium text-(--text)">
        {p.label}
        {p.isPartial ? <span className="text-(--muted)"> · so far</span> : null}
      </p>
      <ul className="mt-1.5 flex flex-col gap-0.5 text-xs">
        <li className="flex items-center justify-between gap-3 pb-num">
          <span className="text-(--muted)">Income</span>
          <span className="text-(--text)">
            {formatCurrency(p.income ?? 0, currency, locale)}
          </span>
        </li>
        <li className="flex items-center justify-between gap-3 pb-num">
          <span className="text-(--muted)">Fixed</span>
          <span className="text-(--text)">
            {formatCurrency(p.fixed ?? 0, currency, locale)}
          </span>
        </li>
        <li className="flex items-center justify-between gap-3 pb-num">
          <span className="text-(--muted)">Variable</span>
          <span className="text-(--text)">
            {formatCurrency(p.variable ?? 0, currency, locale)}
          </span>
        </li>
      </ul>
    </div>
  );
}

function compactCurrency(paise: number, currency: string, locale: string): string {
  const n = paise / 100;
  if (Math.abs(n) >= 1_00_000) {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(n);
  }
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

export function TrajectoryCard({ monthlyTotals, currency, locale }: Props) {
  const data = useMemo<Point[]>(() => {
    const historical: Point[] = monthlyTotals.map((m, i) => ({
      label: `${m.label} ${String(m.year).slice(-2)}`,
      fixed: m.fixedPaise,
      variable: m.variablePaise,
      income: m.incomePaise,
      spend: m.fixedPaise + m.variablePaise,
      // The last bucket is the current month (the series ends "now").
      isPartial: i === monthlyTotals.length - 1,
    }));
    const forecast = buildForecast(monthlyTotals).map((f) => ({
      label: f.label,
      fixed: null,
      variable: null,
      income: null,
      spend: null,
      forecastBand: [f.lowSpendPaise, f.highSpendPaise] as [number, number],
      forecastLow: f.lowSpendPaise,
      forecastHigh: f.highSpendPaise,
      forecastMean: f.meanSpendPaise,
      forecastIncome: f.forecastIncomePaise,
      isForecast: true,
    }));
    return [...historical, ...forecast];
  }, [monthlyTotals]);

  const hasIncome = data.some((d) => (d.income ?? 0) > 0);
  const hasSpend = data.some((d) => (d.spend ?? 0) > 0);
  const forecastStartIdx = useMemo(
    () => data.findIndex((d) => d.isForecast),
    [data],
  );

  // Screen-reader summary: the chart itself is aria-hidden.
  const summary = useMemo(() => {
    const fmt = (p: number) => formatCurrency(p, currency, locale);
    const hist = monthlyTotals
      .map(
        (m) =>
          `${m.label} ${m.year}: income ${fmt(m.incomePaise)}, fixed ${fmt(m.fixedPaise)}, variable ${fmt(m.variablePaise)}`,
      )
      .join("; ");
    const fc = data
      .filter((d) => d.isForecast)
      .map(
        (d) =>
          `${d.label}: likely spend ${fmt(d.forecastMean ?? 0)} (range ${fmt(d.forecastLow ?? 0)} to ${fmt(d.forecastHigh ?? 0)})`,
      )
      .join("; ");
    return `Monthly trend. ${hist}.${fc ? ` Forecast: ${fc}.` : ""}`;
  }, [monthlyTotals, data, currency, locale]);

  if (!hasIncome && !hasSpend) {
    return (
      <Card className="flex flex-col gap-3">
        <CardHeader>
          <CardTitle>Trajectory</CardTitle>
          <CardDescription>6-month trend</CardDescription>
        </CardHeader>
        <div className="rounded-input border border-dashed border-(--border) bg-(--surface-2)/30 p-6 text-center text-sm text-(--muted)">
          Log a few months of income and expenses to see the long view.
        </div>
      </Card>
    );
  }

  return (
    <Card className="flex flex-col gap-4">
      <CardHeader>
        <div>
          <CardTitle>Trajectory</CardTitle>
          <CardDescription>
            6 months back (this month so far), 3 months forecast · likely range shaded
          </CardDescription>
        </div>
        <div
          aria-hidden
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-(--muted)"
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-(--series-fixed)" />
            Fixed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-(--series-variable)" />
            Variable
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3 bg-(--text)" />
            Income
          </span>
          {forecastStartIdx >= 0 ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-3 rounded-sm border border-dashed border-(--muted) bg-(--muted)/20" />
              Forecast range
            </span>
          ) : null}
        </div>
      </CardHeader>

      <p className="sr-only">{summary}</p>
      <div className="-mx-4 h-[260px] sm:mx-0" aria-hidden>
        <ResponsiveContainer>
          <ComposedChart
            data={data}
            margin={{ top: 8, right: 24, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id="varFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--series-variable)" stopOpacity={0.45} />
                <stop offset="100%" stopColor="var(--series-variable)" stopOpacity={0.08} />
              </linearGradient>
              <linearGradient id="fixedFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--series-fixed)" stopOpacity={0.45} />
                <stop offset="100%" stopColor="var(--series-fixed)" stopOpacity={0.08} />
              </linearGradient>
              <linearGradient id="forecastFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--muted)" stopOpacity={0.25} />
                <stop offset="100%" stopColor="var(--muted)" stopOpacity={0.05} />
              </linearGradient>
            </defs>
            <CartesianGrid
              stroke="var(--border)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              tick={{ fill: "var(--muted)", fontSize: 12 }}
              axisLine={{ stroke: "var(--border)" }}
              tickLine={false}
            />
            <YAxis
              tickFormatter={(v: number) => compactCurrency(v, currency, locale)}
              tick={{ fill: "var(--muted)", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={62}
            />
            <Tooltip
              content={<ChartTooltip currency={currency} locale={locale} />}
            />
            {forecastStartIdx >= 0 && data[forecastStartIdx] && data[data.length - 1] ? (
              <ReferenceArea
                x1={data[forecastStartIdx]!.label}
                x2={data[data.length - 1]!.label}
                fill="var(--muted)"
                fillOpacity={0.04}
                stroke="var(--border)"
                strokeDasharray="3 3"
              />
            ) : null}
            <Area
              type="monotone"
              dataKey="forecastBand"
              stroke="none"
              fill="url(#forecastFill)"
              connectNulls={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="forecastMean"
              stroke="var(--muted)"
              strokeWidth={1.5}
              strokeDasharray="4 4"
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="forecastIncome"
              stroke="var(--text)"
              strokeWidth={2}
              strokeDasharray="4 4"
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="fixed"
              stackId="1"
              stroke="var(--series-fixed)"
              strokeWidth={2}
              fill="url(#fixedFill)"
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="variable"
              stackId="1"
              stroke="var(--series-variable)"
              strokeWidth={2}
              fill="url(#varFill)"
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="income"
              stroke="var(--text)"
              strokeWidth={2}
              dot={{ r: 3, fill: "var(--text)" }}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
