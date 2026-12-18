import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors goal detail: back link + header → progress → history. */
export default function GoalDetailLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading goal">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-11 w-20" />
        <div className="flex items-end justify-between gap-3">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-9 w-40" />
            <Skeleton className="h-4 w-64" />
          </div>
          <Skeleton className="h-10 w-16" />
        </div>
      </div>
      <Skeleton className="h-40 w-full" />
      <div className="flex flex-col gap-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
    </div>
  );
}
