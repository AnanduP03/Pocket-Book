import { Skeleton } from "@/components/ui/skeleton";

function SectionSkeleton({ rows }: { rows: number }) {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-7 w-28" />
      <div className="divide-y divide-(--border) rounded-card border border-(--border) bg-(--surface)">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex min-h-16 items-center gap-3 px-4 py-3">
            <Skeleton className="h-9 w-9" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-1.5 w-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CategoriesLoading() {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-3">
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-10 w-20" />
        </div>
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <SectionSkeleton rows={5} />
      <SectionSkeleton rows={3} />
    </div>
  );
}
