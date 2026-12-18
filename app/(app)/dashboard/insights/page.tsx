import nextDynamic from "next/dynamic";
import { NavHeader } from "@/components/layout/BackLink";
import { fetchInsightsCore } from "@/features/dashboard/queries";
import { Skeleton } from "@/components/ui/skeleton";
import { InView } from "@/components/ui/in-view";

const CategoryBreakdown = nextDynamic(
  () =>
    import("@/features/dashboard/components/CategoryBreakdown").then(
      (m) => m.CategoryBreakdown,
    ),
  { loading: () => <Skeleton className="h-[420px] w-full" /> },
);

const SpendingHeatmapCard = nextDynamic(
  () =>
    import("@/features/dashboard/components/SpendingHeatmapCard").then(
      (m) => m.SpendingHeatmapCard,
    ),
  { loading: () => <Skeleton className="h-[420px] w-full" /> },
);

// Recharts is heavy: load the trajectory chart's chunk only when the card
// scrolls near the viewport.
const TrajectoryCard = nextDynamic(
  () =>
    import("@/features/dashboard/components/TrajectoryCard").then(
      (m) => m.TrajectoryCard,
    ),
  { loading: () => <Skeleton className="h-[360px] w-full" /> },
);

export const dynamic = "force-dynamic";

export default async function InsightsPage() {
  const data = await fetchInsightsCore();

  return (
    <div className="flex flex-col gap-5">
      <NavHeader back={{ href: "/dashboard", label: "Home" }} title="Insights" />

      <CategoryBreakdown currency={data.currency} locale={data.locale} />

      <InView fallback={<Skeleton className="h-[360px] w-full" />} rootMargin="200px">
        <TrajectoryCard
          monthlyTotals={data.monthlyTotals}
          currency={data.currency}
          locale={data.locale}
        />
      </InView>

      <InView fallback={<Skeleton className="h-[420px] w-full" />} rootMargin="200px">
        <SpendingHeatmapCard
          categories={data.categories}
          currency={data.currency}
          locale={data.locale}
        />
      </InView>
    </div>
  );
}
