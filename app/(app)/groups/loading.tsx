import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors Groups: back link + title, then the list. */
export default function GroupsLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading groups">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-4 w-72" />
      </div>
      <Skeleton className="h-48 w-full" />
    </div>
  );
}
