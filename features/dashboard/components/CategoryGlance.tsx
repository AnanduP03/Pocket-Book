"use client";

import Link from "next/link";
import { ChartColumn, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { InlineError } from "@/components/ui/inline-error";
import { formatCurrency } from "@/lib/format/money";
import { useDashboardBreakdowns } from "../hooks/useDashboardCharts";
import { isCategoryAboveUsual, MIN_FULL_MONTHS } from "../lib/insights";

type Props = { currency: string; locale: string };

/** Top three variable categories this month, with a quiet "above usual"
 *  note. The full breakdown, trend and heatmap live on the Insights screen. */
export function CategoryGlance({ currency, locale }: Props) {
  const { data, isLoading, isError, refetch, isFetching } =
    useDashboardBreakdowns();

  if (isLoading) return <Skeleton className="h-[188px] w-full" />;
  if (isError && !data) {
    return (
      <InlineError
        message="Couldn’t load where your money went."
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  }

  const months = data?.monthlyBreakdowns ?? [];
  const current = months[months.length - 1];
  const rows = (current?.variable ?? []).slice(0, 3);

  // Insights stays reachable even before there is anything to break down.
  if (rows.length === 0) {
    return (
      <Link
        href="/dashboard/insights"
        transitionTypes={["nav-forward"]}
        className="pb-card flex min-h-16 items-center gap-3 rounded-card border border-(--border) bg-(--surface) p-5 transition-colors hover:bg-(--surface-2)/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
        data-padding="lg"
      >
        <span
          aria-hidden
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-(--accent)/30"
        >
          <ChartColumn className="h-4 w-4 text-(--text)" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold text-(--text)">
            Insights
          </span>
          <span className="block text-sm text-(--muted)">
            Trends, categories and your spending calendar
          </span>
        </span>
        <ChevronRight className="h-4 w-4 text-(--muted)" aria-hidden />
      </Link>
    );
  }

  const max = rows[0]?.paise || 1;
  // Same rule and history requirement as the Insights list.
  const above =
    current !== undefined && current.trailingCount >= MIN_FULL_MONTHS
      ? rows.find((r) => isCategoryAboveUsual(r.paise, r.avgPaise))
      : undefined;

  return (
    <Card
      role="region"
      aria-label="Where it went"
      padding="lg"
      className="flex flex-col gap-4"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold tracking-tight text-(--text)">
          Where it went
        </h2>
        <Link
          href="/dashboard/insights"
          transitionTypes={["nav-forward"]}
          className="inline-flex min-h-11 items-center gap-0.5 rounded-input px-1 text-sm font-medium text-(--accent-text) hover:underline underline-offset-2"
        >
          Insights
          <ChevronRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
      <ul className="flex flex-col gap-3">
        {rows.map((r) => (
          <li key={r.categoryId} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3 text-base">
              <span className="truncate text-(--text)">{r.name}</span>
              <span className="pb-amount font-semibold pb-num text-(--text)">
                {formatCurrency(r.paise, currency, locale)}
              </span>
            </div>
            <div className="h-2 rounded-full bg-(--surface-2)">
              <div
                className="h-2 rounded-full"
                style={{
                  width: `${Math.max(4, (r.paise / max) * 100)}%`,
                  backgroundColor: r.color,
                }}
              />
            </div>
          </li>
        ))}
      </ul>
      {above ? (
        <p className="text-sm text-(--muted)">
          {above.name} is already past a usual month.{" "}
          <Link
            href="/dashboard/insights"
            className="-my-3 inline-flex min-h-11 items-center px-1 text-(--accent-text) underline-offset-2 hover:underline"
          >
            See why
          </Link>
        </p>
      ) : null}
    </Card>
  );
}
