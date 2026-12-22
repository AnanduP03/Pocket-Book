import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors Budgets: back link + title, summary card, list. */
export default function BudgetsLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading budgets">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-9 w-32" />
        <Skeleton className="h-4 w-72" />
      </div>
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}
