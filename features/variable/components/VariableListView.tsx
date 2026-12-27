"use client";

import Link from "next/link";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { emitAppEvent } from "@/lib/events";
import { invalidateFor, qk } from "@/lib/query-keys";
import { useUndoableDelete } from "@/lib/hooks/use-undoable-delete";
import { getInternal, toQuery } from "@/lib/internal-api";
import {
  Plus,
  Receipt,
  Tag,
  Trash2,
  X,
  ImageUp,
  Layers,
  ListChecks,
} from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { PageHeader } from "@/components/layout/PageHeader";
import { ConfirmDialog } from "@/features/shared/components/ConfirmDialog";
import { VariableList } from "./VariableList";
import { SpendingSummary, type MonthBudget } from "./SpendingSummary";
import { SpendingFilters } from "./SpendingFilters";
import { DEFAULT_SORT, type VariableFiltersState } from "../lib/filters";
import { todayInTimeZone } from "@/lib/format/date";
import { VARIABLE_SORTS, type VariableSort } from "../lib/sort";
import {
  bulkDeleteVariableAction,
  bulkSetCategoryAction,
  bulkSetGroupAction,
  createVariableAction,
  deleteVariableAction,
  type VariablePage,
} from "../actions";
import { useGroups } from "@/features/groups/components/GroupsContext";
import { GroupsStrip } from "@/features/groups/components/GroupsStrip";
import { noteGroupUse, usePickableGroups } from "@/features/groups/lib/use-recent-groups";
import type { GroupRow } from "@/features/groups/queries";
import type { PlainCategory } from "@/db/repositories/categories";
import type {
  PlainVariable,
  VariableRangeSummary as VariableRangeSummaryData,
} from "@/db/repositories/variable";

// The add/edit sheet is closed on first paint. Loading it as its own
// client chunk keeps the form stack (react-hook-form, zod, resolvers)
// out of this page's entry scripts; it is fetched right after hydration.
const VariableForm = dynamic(
  () => import("./VariableForm").then((m) => m.VariableForm),
  {
    ssr: false,
  },
);

const PAGE_SIZE = 20;

/** Date fields to revive from the JSON read endpoints. */
const VARIABLE_DATE_KEYS = new Set([
  "date",
  "createdAt",
  "updatedAt",
  "rangeStart",
  "rangeEnd",
  "start",
  "end",
  "bucketStart",
  "priorStart",
  "priorEnd",
]);

type PageParam = { page: number; before: string | null };

type Props = {
  initial: VariablePage;
  initialSummary: VariableRangeSummaryData;
  initialFilterStart: Date;
  initialFilterEnd: Date;
  categories: PlainCategory[];
  defaultCurrency: string;
  defaultLocale: string;
  timeZone?: string | undefined;
  /** Server-rendered header extra (the phone profile button). */
  headerAction?: React.ReactNode;
  /** Monthly budgets in force this month, by category. */
  budgets: Record<string, MonthBudget>;
  /** Groups with their totals, for the strip under the summary. */
  groupRows: GroupRow[];
};

export function VariableListView({
  initial,
  initialSummary,
  initialFilterStart,
  initialFilterEnd,
  categories,
  defaultCurrency,
  defaultLocale,
  timeZone,
  headerAction,
  budgets,
  groupRows,
}: Props) {
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const groups = useGroups();
  const groupChoices = usePickableGroups(null);

  const [filters, setFilters] = useState<VariableFiltersState>(() => {
    const cat = searchParams.get("cat");
    const q = searchParams.get("q");
    const start = searchParams.get("start");
    const end = searchParams.get("end");
    const sort = searchParams.get("sort");
    const allTime = searchParams.get("range") === "all";
    const bound = (k: string) => {
      const v = searchParams.get(k);
      return v && /^\d+$/.test(v) ? Number(v) : null;
    };
    return {
      start: allTime ? null : start ? new Date(`${start}T00:00:00.000Z`) : initialFilterStart,
      end: allTime ? null : end ? new Date(`${end}T00:00:00.000Z`) : initialFilterEnd,
      categoryIds: cat ? cat.split(",").filter(Boolean) : [],
      groupId: searchParams.get("group"),
      text: q ?? "",
      sort: (VARIABLE_SORTS as readonly string[]).includes(sort ?? "")
        ? (sort as VariableSort)
        : DEFAULT_SORT,
      minAmountPaise: bound("min"),
      maxAmountPaise: bound("max"),
    };
  });
  const narrowed =
    filters.categoryIds.length > 0 ||
    filters.groupId !== null ||
    filters.text.trim() !== "" ||
    filters.minAmountPaise !== null ||
    filters.maxAmountPaise !== null ||
    filters.start?.getTime() !== initialFilterStart.getTime() ||
    filters.end?.getTime() !== initialFilterEnd.getTime();
  // The search box updates instantly; the requests wait for a typing pause
  // (one fetch per word, not per keystroke).
  const searchText = useDebouncedValue(filters.text, 250);
  const [editing, setEditing] = useState<PlainVariable | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmingBulkDelete, setConfirmingBulkDelete] = useState(false);

  const listParams = {
    start: filters.start?.toISOString() ?? null,
    end: filters.end?.toISOString() ?? null,
    cat: filters.categoryIds,
    group: filters.groupId,
    q: searchText,
    sort: filters.sort === DEFAULT_SORT ? null : filters.sort,
    min: filters.minAmountPaise,
    max: filters.maxAmountPaise,
  };
  const isInitialKey =
    filters.sort === DEFAULT_SORT &&
    filters.start?.getTime() === initialFilterStart.getTime() &&
    filters.end?.getTime() === initialFilterEnd.getTime() &&
    filters.categoryIds.length === 0 &&
    filters.groupId === null &&
    searchText === "" &&
    filters.minAmountPaise === null &&
    filters.maxAmountPaise === null;
  const {
    data: pages,
    isFetching,
    isError: listFailed,
    refetch: retryList,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery<VariablePage, Error, InfiniteData<VariablePage, PageParam>, readonly unknown[], PageParam>({
    queryKey: qk.variable.list({
      start: listParams.start,
      end: listParams.end,
      categoryIds: filters.categoryIds,
      groupId: filters.groupId,
      text: searchText,
      sort: filters.sort,
      min: filters.minAmountPaise,
      max: filters.maxAmountPaise,
      infinite: true,
    }),
    // GET route (not a server action): parallel with the summary request
    // and aborted when the filter changes again. Newest-first pages use the
    // keyset cursor, so a delete or a new entry can't shift the next page.
    queryFn: ({ signal, pageParam }) =>
      getInternal<VariablePage>(
        `/api/internal/variable${toQuery({
          ...listParams,
          page: pageParam.page,
          pageSize: PAGE_SIZE,
          before: pageParam.before,
        })}`,
        { signal, dateKeys: VARIABLE_DATE_KEYS },
      ),
    initialPageParam: { page: 1, before: null },
    getNextPageParam: (last, all) => {
      const loaded = all.reduce((n, p) => n + p.items.length, 0);
      if (loaded >= last.total || last.items.length === 0) return undefined;
      return { page: all.length + 1, before: last.nextCursor ?? null };
    },
    // Keep the last results on screen while the next filter loads, instead
    // of flashing the unfiltered first page under the new filters.
    placeholderData: keepPreviousData,
    ...(isInitialKey
      ? { initialData: { pages: [initial], pageParams: [{ page: 1, before: null }] } }
      : {}),
  });
  const items = useMemo(() => pages?.pages.flatMap((p) => p.items) ?? initial.items, [pages, initial.items]);
  const total = pages?.pages[0]?.total ?? initial.total;

  // Load the next page as the end of the list scrolls into view.
  const sentinel = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !isFetchingNextPage) void fetchNextPage();
      },
      { rootMargin: "400px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const isInitialFilterKey =
    filters.start?.getTime() === initialFilterStart.getTime() &&
    filters.end?.getTime() === initialFilterEnd.getTime() &&
    filters.categoryIds.length === 0 &&
    filters.groupId === null &&
    searchText === "" &&
    filters.minAmountPaise === null &&
    filters.maxAmountPaise === null;

  const { data: summary = initialSummary, isFetching: isSummaryFetching } =
    useQuery<VariableRangeSummaryData>({
      queryKey: qk.variable.summary({
        start: filters.start?.toISOString() ?? null,
        end: filters.end?.toISOString() ?? null,
        categoryIds: filters.categoryIds,
        groupId: filters.groupId,
        text: searchText,
        min: filters.minAmountPaise,
        max: filters.maxAmountPaise,
      }),
      queryFn: ({ signal }) =>
        getInternal<VariableRangeSummaryData>(
          `/api/internal/variable/summary${toQuery({
            start: filters.start?.toISOString() ?? null,
            end: filters.end?.toISOString() ?? null,
            cat: filters.categoryIds,
            group: filters.groupId,
            q: searchText,
            min: filters.minAmountPaise,
            max: filters.maxAmountPaise,
          })}`,
          { signal, dateKeys: VARIABLE_DATE_KEYS },
        ),
      placeholderData: keepPreviousData,
      ...(isInitialFilterKey ? { initialData: initialSummary } : {}),
    });

  const { deleteOne, deleteMany } = useUndoableDelete<PlainVariable>({
    keys: [qk.variable.listRoot],
    domains: ["variable"],
    action: deleteVariableAction,
    bulkAction: bulkDeleteVariableAction,
    // Re-create with the same fields; a fresh clientId keeps a double-tapped
    // Undo from inserting twice.
    restore: (e) =>
      createVariableAction({
        date: e.date,
        amountPaise: e.amountPaise,
        currency: e.currency,
        categoryId: e.categoryId,
        note: e.note,
        tags: e.tags,
        cardId: e.cardId ?? null,
        groupId: e.groupId ?? null,
        clientId: crypto.randomUUID(),
      }),
    label: () => "Expense deleted",
    bulkLabel: (n) => `Deleted ${n} ${n === 1 ? "expense" : "expenses"}`,
  });

  function updateFilters(next: VariableFiltersState) {
    setFilters(next);

    const params = new URLSearchParams();
    if (next.categoryIds.length > 0)
      params.set("cat", next.categoryIds.join(","));
    if (next.groupId) params.set("group", next.groupId);
    if (!next.start && !next.end) params.set("range", "all");
    if (next.text) params.set("q", next.text);
    if (next.sort !== DEFAULT_SORT) params.set("sort", next.sort);
    if (next.minAmountPaise !== null)
      params.set("min", String(next.minAmountPaise));
    if (next.maxAmountPaise !== null)
      params.set("max", String(next.maxAmountPaise));
    if (next.start && next.start.getTime() !== initialFilterStart.getTime()) {
      params.set("start", next.start.toISOString().slice(0, 10));
    }
    if (next.end && next.end.getTime() !== initialFilterEnd.getTime()) {
      params.set("end", next.end.toISOString().slice(0, 10));
    }
    const qs = params.toString();
    // Native history: keeps the URL shareable without re-running the
    // server page (the list refetches on the client from its own query).
    window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelectedIds(new Set());
  }

  // Tell global chrome (FAB, mobile tab bar) when select mode is on so
  // they hide and surrender the bottom safe area to the action bar.
  useEffect(() => {
    emitAppEvent("pocketbook:select-mode", selectMode);
    return () => emitAppEvent("pocketbook:select-mode", false);
  }, [selectMode]);

  function toggleSelect(item: PlainVariable) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  }

  function runBulkDelete() {
    const picked = items.filter((i) => selectedIds.has(i.id));
    if (picked.length === 0) return;
    setConfirmingBulkDelete(false);
    exitSelectMode();
    deleteMany(picked);
  }

  async function runBulkSetCategory(categoryId: string) {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    const res = await bulkSetCategoryAction(ids, categoryId);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(
      `Recategorized ${res.data.updated} ${res.data.updated === 1 ? "expense" : "expenses"}`,
    );
    exitSelectMode();
    await invalidateFor(queryClient, "variable");
  }

  async function runBulkSetGroup(groupId: string | null, name?: string) {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    const res = await bulkSetGroupAction(ids, groupId).catch(() => null);
    if (!res?.ok) {
      toast.error(res ? res.error.message : "Couldn't reach the server. Try again.");
      return;
    }
    const what = `${res.data.updated} ${res.data.updated === 1 ? "expense" : "expenses"}`;
    noteGroupUse(groupId);
    toast.success(groupId ? `Added ${what} to ${name}` : `Took ${what} out of their group`);
    exitSelectMode();
    await invalidateFor(queryClient, "variable");
  }

  const variableCategories = useMemo(
    () => categories.filter((c) => c.type === "Variable"),
    [categories],
  );

  const today = todayInTimeZone(timeZone);
  // Budgets apply to this calendar month; show them only for that view
  // (a category filter is fine, a search or amount range isn't).
  const budgetsInView =
    filters.start?.getTime() === initialFilterStart.getTime() &&
    filters.end?.getTime() === initialFilterEnd.getTime() &&
    searchText === "" &&
    filters.groupId === null &&
    filters.minAmountPaise === null &&
    filters.maxAmountPaise === null
      ? budgets
      : null;
  // Whole-day totals come from the summary's day buckets (the list may
  // have loaded only part of a day).
  const dayTotals = useMemo(() => {
    if (summary.bucketUnit !== "day") return null;
    const m = new Map<string, number>();
    for (const b of summary.buckets) m.set(new Date(b.start).toISOString().slice(0, 10), b.paise);
    return m;
  }, [summary]);

  return (
    <div className="flex flex-col gap-6 pb-20">
      <PageHeader
        title="Spending"
        description="Your day-to-day purchases, newest first."
        action={headerAction}
      />

      <SpendingSummary
        summary={summary}
        categories={categories}
        budgets={budgetsInView}
        hasAnyBudget={Object.keys(budgets).length > 0}
        selectedCategoryIds={filters.categoryIds}
        onToggleCategory={(id) =>
          updateFilters({
            ...filters,
            categoryIds: filters.categoryIds.includes(id)
              ? filters.categoryIds.filter((c) => c !== id)
              : [...filters.categoryIds, id],
          })
        }
        currency={defaultCurrency}
        locale={defaultLocale}
        today={today}
        isFetching={isSummaryFetching}
      />

      {narrowed ? null : (
        <GroupsStrip rows={groupRows} currency={defaultCurrency} locale={defaultLocale} today={today} />
      )}

      <SpendingFilters
        filters={filters}
        onChange={updateFilters}
        categories={categories}
        today={today}
        defaultRange={{ start: initialFilterStart, end: initialFilterEnd }}
        currency={defaultCurrency}
        locale={defaultLocale}
        resultCount={isFetching && !isFetchingNextPage ? null : total}
        trailing={
          <>
          {/* Long-press also starts selecting on touch; this is the way in
              for a mouse or keyboard. */}
          <button
            type="button"
            onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
            aria-pressed={selectMode}
            title={selectMode ? "Stop selecting" : "Select several"}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 rounded-full border border-(--border) bg-(--surface) text-sm font-medium text-(--text) hover:bg-(--surface-2) aria-pressed:bg-(--accent)/30 sm:w-auto sm:px-3.5"
          >
            <ListChecks className="h-4 w-4" aria-hidden />
            <span className="sr-only sm:not-sr-only">{selectMode ? "Done" : "Select"}</span>
          </button>
          <Link
            href="/variable/import"
            aria-label="Import from screenshots"
            title="Import from screenshots"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 rounded-full border border-(--border) bg-(--surface) text-sm font-medium text-(--text) hover:bg-(--surface-2) sm:w-auto sm:px-3.5"
          >
            <ImageUp className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">Import</span>
          </Link>
          </>
        }
      />

      <div className={cn("transition-opacity", isFetching && !isFetchingNextPage && "opacity-60")} aria-busy={isFetching}>
        {listFailed ? (
          <ErrorState
            title="Couldn't load your spending"
            onRetry={() => void retryList()}
            retrying={isFetching}
          />
        ) : (
          <VariableList
            items={items}
            dayTotals={dayTotals}
            categories={categories}
            locale={defaultLocale}
            onEdit={(e) => setEditing(e)}
            onDelete={deleteOne}
            selectMode={selectMode}
            selectedIds={selectedIds}
            onLongPress={(e) => {
              setSelectMode(true);
              setSelectedIds(new Set([e.id]));
            }}
            onSelectToggle={toggleSelect}
            flatLabel={
              filters.sort === "amount-desc"
                ? "Highest first"
                : filters.sort === "amount-asc"
                  ? "Lowest first"
                  : undefined
            }
            today={today}
            empty={
              // The month range is the default view, not a filter: only the
              // user's own narrowing counts (it used to say "Nothing matches
              // those filters" to every new user).
              narrowed ? (
                <EmptyState
                  title="Nothing matches"
                  description="No spending fits these filters. Try a wider range or fewer filters."
                  action={
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() =>
                        updateFilters({
                          ...filters,
                          start: initialFilterStart,
                          end: initialFilterEnd,
                          categoryIds: [],
                          groupId: null,
                          text: "",
                          minAmountPaise: null,
                          maxAmountPaise: null,
                        })
                      }
                    >
                      Clear filters
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={<Receipt />}
                  title="Nothing logged this month yet"
                  description="Log what you spend as you go: a coffee, a cab, groceries. It takes a few seconds."
                  action={
                    <Button
                      type="button"
                      onClick={() => emitAppEvent("pocketbook:open-quick-log")}
                    >
                      <Plus className="h-4 w-4" aria-hidden /> Log an expense
                    </Button>
                  }
                />
              )
            }
          />
        )}
      </div>

      {hasNextPage ? (
        <div ref={sentinel} className="flex justify-center">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            {isFetchingNextPage ? "Loading…" : `Show more (${total - items.length} left)`}
          </Button>
        </div>
      ) : null}

      <VariableForm
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        categories={categories}
        defaultCurrency={defaultCurrency}
        defaultLocale={defaultLocale}
        expense={editing ?? undefined}
        recentForPrediction={items}
        timeZone={timeZone}
      />

      <ConfirmDialog
        open={confirmingBulkDelete}
        onOpenChange={(open) => {
          if (!open) setConfirmingBulkDelete(false);
        }}
        title={`Delete ${selectedIds.size} ${selectedIds.size === 1 ? "expense" : "expenses"}?`}
        description="You'll have a few seconds to undo."
        confirmLabel="Delete"
        destructive
        onConfirm={runBulkDelete}
      />

      {selectMode ? (
        <div
          className="fixed inset-x-0 bottom-0 z-40 border-t border-(--border) bg-(--surface)/95 px-3 pt-3 backdrop-blur-sm"
          style={{ paddingBottom: "calc(var(--safe-bottom) + 0.75rem)" }}
        >
          <div
            role="toolbar"
            aria-label="Bulk actions"
            className="mx-auto flex max-w-2xl items-center gap-2"
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Cancel selection"
              onClick={exitSelectMode}
            >
              <X className="h-3.5 w-3.5" aria-hidden /> Cancel
            </Button>
            <span className="whitespace-nowrap px-1 text-sm pb-num text-(--text)">
              {selectedIds.size} selected
            </span>
            <div className="ml-auto flex items-center gap-1.5">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={
                      selectedIds.size === 0 || variableCategories.length === 0
                    }
                  >
                    <Tag className="h-3.5 w-3.5" aria-hidden />
                    <span className="hidden sm:inline">Recategorize</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-[12rem]">
                  {variableCategories.map((c) => (
                    <DropdownMenuItem
                      key={c.id}
                      onSelect={() => runBulkSetCategory(c.id)}
                    >
                      <CategoryIcon name={c.icon} color={c.color} size="sm" />
                      {c.name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              {groups.length > 0 ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="sm" disabled={selectedIds.size === 0} aria-label="Group">
                      <Layers className="h-3.5 w-3.5" aria-hidden />
                      <span className="hidden sm:inline">Group</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-[12rem]">
                    {groupChoices.map((g) => (
                      <DropdownMenuItem key={g.id} onSelect={() => void runBulkSetGroup(g.id, g.name)}>
                        <Layers className="h-4 w-4 text-(--muted)" aria-hidden />
                        {g.name}
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => void runBulkSetGroup(null)}>No group</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={selectedIds.size === 0}
                onClick={() => setConfirmingBulkDelete(true)}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                <span className="hidden sm:inline">Delete</span>
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
