import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors Money: page header + three summary rows. */
export default function MoneyLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading Money">
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-4 w-64" />
        </div>
        <Skeleton className="h-11 w-11 rounded-full lg:hidden" />
      </div>
      <div className="flex flex-col gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    </div>
  );
}
