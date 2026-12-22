import Link from "next/link";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NavHeader } from "@/components/layout/BackLink";
import { fetchInsightsCore } from "@/features/dashboard/queries";
import { InsightsCharts } from "@/features/dashboard/components/InsightsCharts";
import { InsightsList } from "@/features/dashboard/components/InsightsList";
import { LongViewCards } from "@/features/dashboard/components/LongViewCards";
import { Skeleton } from "@/components/ui/skeleton";
import { Suspense } from "react";

export const dynamic = "force-dynamic";

export default async function InsightsPage() {
  const data = await fetchInsightsCore();

  return (
    <div className="flex flex-col gap-5">
      <NavHeader
        back={{ href: "/dashboard", label: "Home" }}
        title="Insights"
        action={
          <Button asChild variant="outline" size="sm">
            <Link href="/reports">
              <FileText aria-hidden className="h-4 w-4" /> Reports
            </Link>
          </Button>
        }
      />

      {/* Streams in: it reads row-level spends, the charts shouldn't wait. */}
      <Suspense fallback={<Skeleton className="h-[220px] w-full" />}>
        <InsightsList />
      </Suspense>

      {/* Charts are lazy-loaded inside this Client Component (see its notes). */}
      <InsightsCharts
        currency={data.currency}
        locale={data.locale}
        monthlyTotals={data.monthlyTotals}
        categories={data.categories}
      />

      <Suspense fallback={<Skeleton className="h-[260px] w-full" />}>
        <LongViewCards />
      </Suspense>
    </div>
  );
}
