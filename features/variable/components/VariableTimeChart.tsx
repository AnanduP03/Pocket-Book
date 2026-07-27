"use client";

import { useMemo } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format/money";
import { formatBucketLabel } from "../lib/format-bucket-label";
import type { VariableRangeBucket } from "@/db/repositories/variable";
import type { BucketUnit } from "../lib/bucket-boundaries";

type Props = {
  buckets: VariableRangeBucket[];
  bucketUnit: BucketUnit;
  currency: string;
  locale: string;
  isFetching: boolean;
};

const UNIT_SUBTITLE: Record<BucketUnit, string> = {
  day: "By day",
  week: "By week",
  month: "By month",
};

type ChartDatum = {
  key: number;
  label: string;
  paise: number;
  count: number;
};

type TrendTooltipProps = {
  active?: boolean;
  payload?: Array<{ payload: ChartDatum }>;
  currency: string;
  locale: string;
};

function TrendTooltip({
  active,
  payload,
  currency,
  locale,
}: TrendTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;
  return (
    <div className="rounded-[var(--radius-input)] border border-(--border) bg-(--surface) px-2.5 py-1.5 shadow-(--shadow-sheet)">
      <p className="text-xs font-medium text-(--text)">{point.label}</p>
      <p className="text-xs tabular-nums text-(--muted)">
        {formatCurrency(point.paise, currency, locale)}
      </p>
      {point.count > 0 ? (
        <p className="text-[10px] tabular-nums text-(--muted)">
          {point.count} {point.count === 1 ? "expense" : "expenses"}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Bar chart of spend over the active filter's range, one bar per bucket
 * (day/week/month, auto-picked). Ships alongside VariableRangeSummary
 * so the user can see both totals and shape without switching context.
 */
export function VariableTimeChart({
  buckets,
  bucketUnit,
  currency,
  locale,
  isFetching,
}: Props) {
  const data: ChartDatum[] = useMemo(
    () =>
      buckets.map((b) => ({
        key: b.start.getTime(),
        label: formatBucketLabel(b.start, bucketUnit, locale),
        paise: b.paise,
        count: b.count,
      })),
    [buckets, bucketUnit, locale],
  );

  const hasSpend = data.some((d) => d.paise > 0);

  return (
    <Card
      className={cn(
        "flex flex-col gap-3 transition-opacity",
        isFetching && "opacity-60",
      )}
    >
      <CardHeader>
        <div>
          <CardTitle>Spending trend</CardTitle>
          <CardDescription>{UNIT_SUBTITLE[bucketUnit]}</CardDescription>
        </div>
      </CardHeader>

      {data.length === 0 || !hasSpend ? (
        <div className="rounded-[var(--radius-input)] border border-dashed border-(--border) bg-(--surface-2)/30 p-6 text-center text-sm text-(--muted)">
          No spending in this range.
        </div>
      ) : (
        <div className="h-[180px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 4, right: 12, bottom: 0, left: 12 }}
            >
              <XAxis
                dataKey="label"
                interval="preserveStartEnd"
                minTickGap={24}
                tick={{ fontSize: 11, fill: "var(--muted)" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: "var(--surface-2)" }}
                content={<TrendTooltip currency={currency} locale={locale} />}
              />
              <Bar
                dataKey="paise"
                fill="var(--accent)"
                radius={[3, 3, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
