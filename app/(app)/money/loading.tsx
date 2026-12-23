import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors Money: page header + the section cards, two columns on wide screens. */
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
      <div className="grid gap-4 lg:grid-cols-2">
        {[
          ["h-40", "h-72"],
          ["h-56", "h-32", "h-32"],
        ].map((column, c) => (
          <div key={c} className="flex flex-col gap-4">
            {column.map((h, i) => (
              <Skeleton key={i} className={`${h} w-full lg:grow`} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
