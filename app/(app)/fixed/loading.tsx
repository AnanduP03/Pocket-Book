import { Skeleton } from "@/components/ui/skeleton";

export default function FixedLoading() {
  return (
    <div className="flex flex-col gap-6 pb-20">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-4 w-64" />
        </div>
        <Skeleton className="h-9 w-24" />
      </div>

      <Skeleton className="h-[196px] w-full rounded-[var(--radius-card)]" />

      <div className="flex items-center gap-2">
        <Skeleton className="h-9 w-28 rounded-full" />
        <Skeleton className="h-9 flex-1 rounded-[var(--radius-input)]" />
      </div>

      <div className="flex flex-col gap-2">
        <Skeleton className="h-3 w-20" />
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton
            key={i}
            className="h-[76px] w-full rounded-[var(--radius-card)]"
          />
        ))}
      </div>

      <Skeleton className="h-[180px] w-full rounded-[var(--radius-card)]" />
    </div>
  );
}
