import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors Goals: header with action → summary → goal cards. */
export default function GoalsLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading goals">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-11 w-20" />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-9 w-28" />
            <Skeleton className="h-4 w-72" />
          </div>
          <Skeleton className="h-10 w-28" />
        </div>
      </div>
      <Skeleton className="h-28 w-full" />
      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-36 w-full" />
        ))}
      </div>
    </div>
  );
}
