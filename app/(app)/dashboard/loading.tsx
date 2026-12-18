import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors the Home layout: header → hero → spent today → inbox → glances. */
export default function DashboardLoading() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading Home">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-8 w-24" />
        </div>
        <Skeleton className="h-11 w-11 rounded-full lg:hidden" />
      </div>

      {/* Hero */}
      <div className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-(--border) bg-(--surface) p-5">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-6 w-24 rounded-full" />
        </div>
        <Skeleton className="h-12 w-48 sm:h-14" />
        <Skeleton className="h-5 w-full max-w-sm" />
        <Skeleton className="h-2.5 w-full rounded-full" />
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex flex-col gap-1.5">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-5 w-20" />
            </div>
          ))}
        </div>
      </div>

      {/* Spent today */}
      <div className="flex items-baseline justify-between px-1">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-6 w-20" />
      </div>

      {/* Inbox */}
      <Skeleton className="h-36 w-full" />

      {/* Glances */}
      <Skeleton className="h-[188px] w-full" />
      <Skeleton className="h-28 w-full" />
    </div>
  );
}
