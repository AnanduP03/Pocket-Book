"use client";

import { useMemo, useState } from "react";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { InlineError } from "@/components/ui/inline-error";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/format/money";
import { useDashboardBreakdowns } from "../hooks/useDashboardCharts";
import type { CategoryWithTrend } from "../queries";

type Props = {
  currency: string;
  locale: string;
};

type Tab = "Variable" | "Fixed";

const TAB_OPTIONS = [
  { value: "Variable", label: "Variable" },
  { value: "Fixed", label: "Fixed" },
] as const satisfies readonly { value: Tab; label: string }[];

type DonutTooltipProps = {
  active?: boolean;
  payload?: Array<{ payload: CategoryWithTrend }>;
  currency: string;
  locale: string;
};

function DonutTooltip({ active, payload, currency, locale }: DonutTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;
  return (
    <div className="rounded-input border border-(--border) bg-(--surface) px-2.5 py-1.5 shadow-sheet">
      <p className="text-xs font-medium text-(--text)">{point.name}</p>
      <p className="text-xs pb-num text-(--muted)">
        {formatCurrency(point.paise, currency, locale)}
      </p>
    </div>
  );
}

function TrendBadge({
  delta,
  deltaPct,
  currency,
  locale,
}: {
  delta: number;
  deltaPct: number | null;
  currency: string;
  locale: string;
}) {
  if (deltaPct == null) {
    return (
      <span
        className="inline-flex items-center rounded-full bg-(--surface-2) px-2 py-0.5 text-caption font-medium text-(--muted)"
        title="No comparable history yet"
      >
        New
      </span>
    );
  }
  if (Math.abs(deltaPct) < 0.5) {
    return (
      <span
        className="inline-flex items-center rounded-full bg-(--surface-2) px-2 py-0.5 text-caption font-medium text-(--muted)"
        title="Right at your trailing average"
      >
        On par
      </span>
    );
  }
  const up = delta > 0;
  // Colour only what stands out. Small month-to-month drift stays neutral,
  // or every row is orange and none of them reads as a signal.
  const notable = Math.abs(deltaPct) >= 20;
  const tone = !notable
    ? "bg-(--surface-2)"
    : up
      ? "bg-(--warning)/40"
      : "bg-(--success)/40";
  const Icon = up ? ArrowUp : ArrowDown;
  const sign = up ? "+" : "−";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-caption font-medium pb-num text-(--text)",
        tone,
      )}
      title={`${sign}${Math.abs(deltaPct).toFixed(1)}% vs trailing average`}
    >
      <Icon className="h-2.5 w-2.5" aria-hidden />
      {sign}
      {formatCurrency(Math.abs(delta), currency, locale)}
    </span>
  );
}

export function CategoryBreakdown({ currency, locale }: Props) {
  const {
    data: charts,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useDashboardBreakdowns();
  const monthlyBreakdowns = charts?.monthlyBreakdowns ?? [];

  const [tab, setTab] = useState<Tab>("Variable");
  // Offset from "current month": 0 = current, 1 = one month back, etc.
  const [monthOffset, setMonthOffset] = useState(0);
  const lastIndex = Math.max(0, monthlyBreakdowns.length - 1);
  const safeIndex = Math.max(0, lastIndex - monthOffset);
  const breakdown = monthlyBreakdowns[safeIndex];

  const rows = breakdown?.[tab === "Variable" ? "variable" : "fixed"];
  const data = useMemo(() => rows ?? [], [rows]);
  const total = useMemo(() => data.reduce((s, c) => s + c.paise, 0), [data]);
  const isCurrentMonth = monthOffset === 0;
  const trailingCount = breakdown?.trailingCount ?? 0;

  const monthLabel = breakdown
    ? `${breakdown.label} ${breakdown.year}`
    : "—";

  if (isLoading && monthlyBreakdowns.length === 0) {
    return <Skeleton className="h-[420px] w-full" />;
  }
  if (isError && monthlyBreakdowns.length === 0) {
    return (
      <InlineError
        message="Couldn’t load your category breakdown."
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  }

  const summary =
    data.length === 0
      ? ""
      : `${tab} spending for ${monthLabel}, total ${formatCurrency(total, currency, locale)}: ` +
        data
          .map(
            (c) =>
              `${c.name} ${formatCurrency(c.paise, currency, locale)} (${total > 0 ? Math.round((c.paise / total) * 100) : 0}%)`,
          )
          .join(", ") +
        ".";

  return (
    <Card className="flex flex-col gap-4">
      <CardHeader>
        <div>
          <CardTitle>
            {isCurrentMonth ? "This month" : "Past month"}
          </CardTitle>
          <CardDescription>
            {trailingCount > 0
              ? `vs ${trailingCount}-month average`
              : "Add more history to see trends"}
          </CardDescription>
        </div>
        <SegmentedControl
          ariaLabel="Breakdown filter"
          size="sm"
          options={TAB_OPTIONS}
          value={tab}
          onChange={setTab}
        />
      </CardHeader>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Previous month"
          disabled={monthOffset >= lastIndex}
          onClick={() => setMonthOffset((o) => Math.min(lastIndex, o + 1))}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </Button>
        <span className="min-w-[110px] text-center text-sm font-medium pb-num text-(--text)">
          {monthLabel}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Next month"
          disabled={monthOffset === 0}
          onClick={() => setMonthOffset((o) => Math.max(0, o - 1))}
        >
          <ChevronRight className="h-4 w-4" aria-hidden />
        </Button>
        <span className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="eyebrow text-(--muted)">
            Total
          </span>
          <span className="pb-num text-base font-semibold text-(--text)">
            {formatCurrency(total, currency, locale)}
          </span>
          {!isCurrentMonth ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setMonthOffset(0)}
            >
              Jump to current
            </Button>
          ) : null}
        </span>
      </div>

      {data.length === 0 ? (
        <div className="rounded-input border border-dashed border-(--border) bg-(--surface-2)/30 p-6 text-center text-sm text-(--muted)">
          {tab === "Variable"
            ? `No variable spending logged for ${monthLabel}.`
            : `No fixed renewals fell in ${monthLabel} — quarterly or yearly bills only show up on their renewal months.`}
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-[1fr_2fr] md:items-center">
          <p className="sr-only">{summary}</p>
          <div
            aria-hidden
            className="relative mx-auto aspect-square w-full max-w-[280px] shrink-0 md:max-w-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="paise"
                  nameKey="name"
                  innerRadius="55%"
                  outerRadius="92%"
                  strokeWidth={2}
                  stroke="var(--surface)"
                  isAnimationActive={false}
                >
                  {data.map((s) => (
                    <Cell key={s.categoryId} fill={s.color} />
                  ))}
                </Pie>
                <Tooltip
                  content={<DonutTooltip currency={currency} locale={locale} />}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <ul className="flex flex-col gap-2.5">
            {data.map((c) => {
              const share = total > 0 ? (c.paise / total) * 100 : 0;
              return (
                <li
                  key={c.categoryId}
                  className="flex flex-col gap-1.5"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: c.color }}
                      />
                      <p className="truncate text-sm text-(--text)">{c.name}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <p className="pb-num text-sm font-medium text-(--text)">
                        {formatCurrency(c.paise, currency, locale)}
                      </p>
                      {trailingCount > 0 ? (
                        <TrendBadge
                          delta={c.deltaPaise}
                          deltaPct={c.deltaPct}
                          currency={currency}
                          locale={locale}
                        />
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-(--surface-2)">
                      <div
                        className="pb-bar h-full rounded-full"
                        style={{ width: `${share}%`, background: c.color }}
                        aria-hidden
                      />
                    </div>
                    <span className="shrink-0 pb-num text-caption text-(--muted)">
                      {share.toFixed(0)}%
                      {trailingCount > 0
                        ? ` · avg ${formatCurrency(c.avgPaise, currency, locale)}`
                        : ""}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Card>
  );
}
