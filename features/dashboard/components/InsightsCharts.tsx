"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import { InView } from "@/components/ui/in-view";
import type { PlainCategory } from "@/db/repositories/categories";
import type { MonthlyTotal } from "../queries";

// The lazy loading has to happen here, in a Client Component. When a Server
// Component calls next/dynamic on a Client Component, Next doesn't split the
// code, so recharts (~110 KB gzipped) used to be in the page's entry scripts.
// ssr: false keeps each chart's code out of the first load: the skeleton is
// server-rendered and the chunk is fetched in the browser. All three cards
// fetch their data on the client and start on a skeleton anyway.

const CategoryBreakdown = dynamic(
  () => import("./CategoryBreakdown").then((m) => m.CategoryBreakdown),
  { ssr: false, loading: () => <Skeleton className="h-[420px] w-full" /> },
);

const TrajectoryCard = dynamic(
  () => import("./TrajectoryCard").then((m) => m.TrajectoryCard),
  { ssr: false, loading: () => <Skeleton className="h-[360px] w-full" /> },
);

const SpendingHeatmapCard = dynamic(
  () => import("./SpendingHeatmapCard").then((m) => m.SpendingHeatmapCard),
  { ssr: false, loading: () => <Skeleton className="h-[420px] w-full" /> },
);

type Props = {
  currency: string;
  locale: string;
  monthlyTotals: MonthlyTotal[];
  categories: PlainCategory[];
};

export function InsightsCharts({ currency, locale, monthlyTotals, categories }: Props) {
  return (
    <>
      <CategoryBreakdown currency={currency} locale={locale} />

      {/* Below the fold: InView mounts these, and so requests their chunks,
          only when the card scrolls near the viewport. */}
      <InView fallback={<Skeleton className="h-[360px] w-full" />} rootMargin="200px">
        <TrajectoryCard monthlyTotals={monthlyTotals} currency={currency} locale={locale} />
      </InView>

      <InView fallback={<Skeleton className="h-[420px] w-full" />} rootMargin="200px">
        <SpendingHeatmapCard categories={categories} currency={currency} locale={locale} />
      </InView>
    </>
  );
}
