import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors Insights: back link + title → breakdown → trajectory → calendar. */
export default function InsightsLoading() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading insights">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-11 w-20" />
        <Skeleton className="h-9 w-32" />
      </div>
      <Skeleton className="h-[420px] w-full" />
      <Skeleton className="h-[340px] w-full" />
      <Skeleton className="h-[420px] w-full" />
    </div>
  );
}
