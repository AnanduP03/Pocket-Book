"use client";

import { useState } from "react";
import { useInfiniteQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { bulkSetGroupAction, type VariablePage } from "@/features/variable/actions";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";
import { formatCurrency } from "@/lib/format/money";
import { getInternal, toQuery } from "@/lib/internal-api";
import { invalidateFor, qk } from "@/lib/query-keys";
import type { PlainCategory } from "@/db/repositories/categories";
import type { PlainGroup } from "@/db/repositories/groups";
import { datesLabel } from "../lib/labels";
import { noteGroupUse } from "../lib/use-recent-groups";

type Props = {
  onClose: () => void;
  group: PlainGroup;
  categories: PlainCategory[];
  currency: string;
  locale: string;
  today: Date;
};

const PAGE_SIZE = 50;
/** The server takes at most this many at once (MAX_BULK_IDS). */
const MAX_PICKED = 500;
const DATE_KEYS = new Set(["date", "createdAt", "updatedAt"]);

/** Put expenses that aren't in a group yet into this one, several at a time. */
export function AddExpensesSheet({ onClose, group, categories, currency, locale, today }: Props) {
  const queryClient = useQueryClient();
  const start = group.startDate ? new Date(group.startDate) : null;
  const end = group.endDate ? new Date(group.endDate) : null;
  const [range, setRange] = useState<"dates" | "all">(start && start <= today ? "dates" : "all");
  const [text, setText] = useState("");
  const query = useDebouncedValue(text.trim(), 250);
  /** Amount by expense id; kept while searching or switching dates. */
  const [picked, setPicked] = useState<ReadonlyMap<string, number>>(new Map());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inDates = range === "dates";
  const params = {
    group: "none",
    start: inDates ? (start?.toISOString() ?? null) : null,
    end: inDates ? (end?.toISOString() ?? null) : null,
    q: query,
  };
  const { data, isPending, isError, isFetching, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteQuery<VariablePage, Error, InfiniteData<VariablePage, string | null>, readonly unknown[], string | null>({
      queryKey: qk.variable.list({ ...params, ungrouped: true }),
      queryFn: ({ signal, pageParam }) =>
        getInternal<VariablePage>(
          `/api/internal/variable${toQuery({ ...params, pageSize: PAGE_SIZE, before: pageParam })}`,
          { signal, dateKeys: DATE_KEYS },
        ),
      // Never show an old list: a row in it may be in a group by now.
      gcTime: 0,
      initialPageParam: null,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
    });
  const items = data?.pages.flatMap((p) => p.items) ?? [];
  const catById = new Map(categories.map((c) => [c.id, c]));
  const dayFmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const money = (p: number) => formatCurrency(p, currency, locale);
  const pickedTotal = [...picked.values()].reduce((s, n) => s + n, 0);
  const allPicked = items.length > 0 && items.every((e) => picked.has(e.id));

  function pick(rows: readonly { id: string; amountPaise: number }[], on: boolean) {
    setError(null);
    setPicked((old) => {
      const next = new Map(old);
      for (const e of rows) {
        if (!on) next.delete(e.id);
        else if (next.size < MAX_PICKED) next.set(e.id, e.amountPaise);
      }
      return next;
    });
  }

  async function add() {
    const ids = [...picked.keys()];
    if (ids.length === 0 || saving) return;
    setSaving(true);
    setError(null);
    const res = await bulkSetGroupAction(ids, group.id, null).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      setError(res ? res.error.message : "Couldn't reach the server. Check your connection and try again.");
      return;
    }
    noteGroupUse(group.id);
    const { updated: n, ids: added } = res.data;
    if (n === 0) {
      setPicked(new Map());
      setError("Those are already in a group.");
      void refetch();
      return;
    }
    toast.success(`Added ${n} ${n === 1 ? "expense" : "expenses"} to ${group.name}`, {
      action: {
        label: "Undo",
        // Only the ones just added, and only if they are still here.
        onClick: async () => {
          const undone = await bulkSetGroupAction(added, null, group.id).catch(() => null);
          if (undone?.ok) toast.success(`Took them out of ${group.name}`);
          else toast.error(undone ? undone.error.message : "Couldn't reach the server. Try again.");
          await invalidateFor(queryClient, "variable");
        },
      },
    });
    void invalidateFor(queryClient, "variable");
    onClose();
  }

  return (
    <Sheet open onOpenChange={(open) => (open ? null : onClose())}>
      <SheetContent dirty={picked.size > 0 && !saving} className="h-[92dvh] max-h-[92dvh] gap-3 overflow-hidden sm:h-[80dvh]">
        <SheetHeader>
          <SheetTitle>Add expenses to {group.name}</SheetTitle>
          <SheetDescription>Ones that aren&apos;t in a group yet, newest first.</SheetDescription>
        </SheetHeader>
        {start ? (
          <SegmentedControl
            ariaLabel="Dates"
            fullWidth
            value={range}
            onChange={setRange}
            options={[
              { value: "dates", label: end ? "On its dates" : datesLabel(group, locale, today) },
              { value: "all", label: "Any day" },
            ]}
          />
        ) : null}
        <Input
          type="search"
          value={text}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search labels and tags"
          aria-label="Search expenses"
          autoComplete="off"
        />

        <div className="-mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2" aria-busy={isFetching}>
          {isPending ? (
            <div className="flex flex-col gap-2" aria-label="Loading expenses">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : isError ? (
            <ErrorState title="Couldn't load your expenses" onRetry={() => void refetch()} retrying={isFetching} />
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center text-sm text-(--muted)">
              <p>
                {query
                  ? "Nothing matches that search."
                  : inDates
                    ? "Nothing to add on these days."
                    : "Nothing to add: every expense is already in a group."}
              </p>
              {inDates ? (
                <Button type="button" variant="outline" onClick={() => setRange("all")}>
                  Look at any day
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              <ul className="divide-y divide-(--border)">
                {items.map((e) => {
                  const c = catById.get(e.categoryId);
                  const name = c?.name ?? "Unknown";
                  return (
                    <li key={e.id}>
                      <label className="flex min-h-14 cursor-pointer select-none items-center gap-3 py-2">
                        <input
                          type="checkbox"
                          checked={picked.has(e.id)}
                          disabled={saving}
                          onChange={(ev) => pick([e], ev.target.checked)}
                          className="h-5 w-5 shrink-0 cursor-pointer accent-(--accent)"
                        />
                        {c ? <CategoryIcon name={c.icon} color={c.color} size="sm" /> : null}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-(--text)">{e.note || name}</span>
                          <span className="block truncate text-xs text-(--muted)">
                            {dayFmt.format(new Date(e.date))}
                            {e.note ? `, ${name}` : ""}
                          </span>
                        </span>
                        <span className="pb-amount pb-num shrink-0 text-sm font-semibold text-(--text)">
                          {money(e.amountPaise)}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {hasNextPage ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full"
                  disabled={isFetchingNextPage}
                  onClick={() => void fetchNextPage()}
                >
                  {isFetchingNextPage ? "Loading…" : "Show more"}
                </Button>
              ) : null}
            </>
          )}
        </div>

        {error ? (
          <p role="alert" className="text-sm text-(--danger-text)">
            {error}
          </p>
        ) : null}
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-12 lg:h-12"
            disabled={items.length === 0 || saving}
            onClick={() => pick(items, !allPicked)}
          >
            {allPicked ? "Clear" : "Select all"}
          </Button>
          <Button type="button" className="h-12 min-w-0 flex-1 lg:h-12" disabled={picked.size === 0 || saving} onClick={() => void add()}>
            <span className="truncate">
              {saving
                ? "Adding…"
                : picked.size === 0
                  ? "Pick expenses"
                  : `Add ${picked.size}, ${money(pickedTotal)}`}
            </span>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
