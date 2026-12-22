"use client";

import Link from "next/link";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useDebouncedValue } from "@/lib/hooks/use-debounced-value";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { emitAppEvent } from "@/lib/events";
import { invalidateFor, qk } from "@/lib/query-keys";
import { useUndoableDelete } from "@/lib/hooks/use-undoable-delete";
import { getInternal, toQuery } from "@/lib/internal-api";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Receipt,
  Tag,
  Trash2,
  X,
  ImageUp,
} from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { PageHeader } from "@/components/layout/PageHeader";
import { ConfirmDialog } from "@/features/shared/components/ConfirmDialog";
import { VariableList } from "./VariableList";
import { VariableRangeSummary } from "./VariableRangeSummary";
import { VariableFilterPill } from "./VariableFilterPill";
import { DEFAULT_SORT, type VariableFiltersState } from "./VariableFilters";
import { todayInTimeZone } from "@/lib/format/date";
import { VARIABLE_SORTS, type VariableSort } from "../lib/sort";
import {
  bulkDeleteVariableAction,
  bulkSetCategoryAction,
  createVariableAction,
  deleteVariableAction,
  type VariablePage,
} from "../actions";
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
]);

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
}: Props) {
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [filters, setFilters] = useState<VariableFiltersState>(() => {
    const cat = searchParams.get("cat");
    const q = searchParams.get("q");
    const start = searchParams.get("start");
    const end = searchParams.get("end");
    const sort = searchParams.get("sort");
    const bound = (k: string) => {
      const v = searchParams.get(k);
      return v && /^\d+$/.test(v) ? Number(v) : null;
    };
    return {
      start: start ? new Date(`${start}T00:00:00.000Z`) : initialFilterStart,
      end: end ? new Date(`${end}T00:00:00.000Z`) : initialFilterEnd,
      categoryIds: cat ? cat.split(",").filter(Boolean) : [],
      text: q ?? "",
      sort: (VARIABLE_SORTS as readonly string[]).includes(sort ?? "")
        ? (sort as VariableSort)
        : DEFAULT_SORT,
      minAmountPaise: bound("min"),
      maxAmountPaise: bound("max"),
    };
  });
  const [page, setPage] = useState(1);
  const narrowed =
    filters.categoryIds.length > 0 ||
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

  // SSR initialData hits when the user first lands (matches the
  // initialFilter* range). Filter / page changes invalidate the cache
  // and refetch — anchor numbers come along on the same response.
  const isInitialKey =
    page === 1 &&
    filters.sort === DEFAULT_SORT &&
    filters.start?.getTime() === initialFilterStart.getTime() &&
    filters.end?.getTime() === initialFilterEnd.getTime() &&
    filters.categoryIds.length === 0 &&
    searchText === "" &&
    filters.minAmountPaise === null &&
    filters.maxAmountPaise === null;

  const {
    data = initial,
    isFetching,
    isError: listFailed,
    refetch: retryList,
  } = useQuery<VariablePage>({
    queryKey: qk.variable.list({
      start: filters.start?.toISOString() ?? null,
      end: filters.end?.toISOString() ?? null,
      categoryIds: filters.categoryIds,
      text: searchText,
      sort: filters.sort,
      min: filters.minAmountPaise,
      max: filters.maxAmountPaise,
      page,
    }),
    // GET route (not a server action): parallel with the summary request
    // and aborted when the filter changes again.
    queryFn: ({ signal }) =>
      getInternal<VariablePage>(
        `/api/internal/variable${toQuery({
          start: filters.start?.toISOString() ?? null,
          end: filters.end?.toISOString() ?? null,
          cat: filters.categoryIds,
          q: searchText,
          sort: filters.sort === DEFAULT_SORT ? null : filters.sort,
          min: filters.minAmountPaise,
          max: filters.maxAmountPaise,
          page,
          pageSize: PAGE_SIZE,
        })}`,
        { signal, dateKeys: VARIABLE_DATE_KEYS },
      ),
    // Keep the last results on screen while the next filter loads, instead
    // of flashing the unfiltered first page under the new filters.
    placeholderData: keepPreviousData,
    ...(isInitialKey ? { initialData: initial } : {}),
  });

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  const isInitialFilterKey =
    filters.start?.getTime() === initialFilterStart.getTime() &&
    filters.end?.getTime() === initialFilterEnd.getTime() &&
    filters.categoryIds.length === 0 &&
    searchText === "" &&
    filters.minAmountPaise === null &&
    filters.maxAmountPaise === null;

  const { data: summary = initialSummary, isFetching: isSummaryFetching } =
    useQuery<VariableRangeSummaryData>({
      queryKey: qk.variable.summary({
        start: filters.start?.toISOString() ?? null,
        end: filters.end?.toISOString() ?? null,
        categoryIds: filters.categoryIds,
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
        clientId: crypto.randomUUID(),
      }),
    label: () => "Expense deleted",
    bulkLabel: (n) => `Deleted ${n} ${n === 1 ? "expense" : "expenses"}`,
  });

  function updateFilters(next: VariableFiltersState) {
    setFilters(next);
    setPage(1);

    const params = new URLSearchParams();
    if (next.categoryIds.length > 0)
      params.set("cat", next.categoryIds.join(","));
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
    const items = data.items.filter((i) => selectedIds.has(i.id));
    if (items.length === 0) return;
    setConfirmingBulkDelete(false);
    exitSelectMode();
    deleteMany(items);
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

  const variableCategories = useMemo(
    () => categories.filter((c) => c.type === "Variable"),
    [categories],
  );

  return (
    <div className="flex flex-col gap-6 pb-20">
      <div className="rise-in" style={{ animationDelay: "0ms" }}>
        <PageHeader
          title="Spending"
          description="Everyday purchases. Use + to add one."
          action={headerAction}
        />
      </div>

      <div className="rise-in" style={{ animationDelay: "60ms" }}>
        <VariableRangeSummary
          totalPaise={summary.totalPaise}
          count={summary.count}
          rangeStart={summary.rangeStart}
          rangeEnd={summary.rangeEnd}
          previousPeriodTotalPaise={summary.previousPeriodTotalPaise}
          currency={defaultCurrency}
          locale={defaultLocale}
          isFetching={isSummaryFetching}
        />
      </div>

      <div className="rise-in" style={{ animationDelay: "120ms" }}>
        <VariableFilterPill
          filters={filters}
          onChange={updateFilters}
          categories={categories}
        />
      </div>

      <div
        className="rise-in flex items-center justify-between text-xs text-(--muted)"
        style={{ animationDelay: "180ms" }}
      >
        <span>
          {listFailed
            ? "Couldn't load"
            : data.total === 0
              ? "No matches"
              : `${data.total} ${data.total === 1 ? "expense" : "expenses"} · page ${page} of ${totalPages}`}
          {isFetching ? " · updating…" : null}
        </span>
        <Link
          href="/variable/import"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-input px-2 font-medium text-(--text) hover:bg-(--surface-2)"
        >
          <ImageUp className="h-4 w-4" aria-hidden />
          Import from screenshots
        </Link>
      </div>

      <div className="rise-in" style={{ animationDelay: "200ms" }}>
        {listFailed ? (
          <ErrorState
            title="Couldn't load your spending"
            onRetry={() => void retryList()}
            retrying={isFetching}
          />
        ) : (
          <VariableList
            items={data.items}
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
            today={todayInTimeZone(timeZone)}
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

      {totalPages > 1 ? (
        <div className="flex items-center justify-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1 || isFetching}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden /> Prev
          </Button>
          <span className="text-xs text-(--muted)">
            {page} / {totalPages}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages || isFetching}
          >
            Next <ChevronRight className="h-4 w-4" aria-hidden />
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
        recentForPrediction={data.items}
        timeZone={timeZone}
        {...(editing ? { expense: editing } : {})}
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
