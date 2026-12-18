"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { emitAppEvent } from "@/lib/events";
import { invalidateFor, qk } from "@/lib/query-keys";
import { useUndoableDelete } from "@/lib/hooks/use-undoable-delete";
import { getInternal, toQuery } from "@/lib/internal-api";
import { ChevronLeft, ChevronRight, Tag, Trash2, X } from "lucide-react";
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
import { VariableForm } from "./VariableForm";
import { VariableList } from "./VariableList";
import { VariableRangeSummary } from "./VariableRangeSummary";
import { VariableFilterPill } from "./VariableFilterPill";
import type { VariableFiltersState } from "./VariableFilters";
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
}: Props) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [filters, setFilters] = useState<VariableFiltersState>(() => {
    const cat = searchParams.get("cat");
    const q = searchParams.get("q");
    const start = searchParams.get("start");
    const end = searchParams.get("end");
    return {
      start: start ? new Date(`${start}T00:00:00.000Z`) : initialFilterStart,
      end: end ? new Date(`${end}T00:00:00.000Z`) : initialFilterEnd,
      categoryIds: cat ? cat.split(",").filter(Boolean) : [],
      text: q ?? "",
    };
  });
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<PlainVariable | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmingBulkDelete, setConfirmingBulkDelete] = useState(false);

  // SSR initialData hits when the user first lands (matches the
  // initialFilter* range). Filter / page changes invalidate the cache
  // and refetch — anchor numbers come along on the same response.
  const isInitialKey =
    page === 1 &&
    filters.start?.getTime() === initialFilterStart.getTime() &&
    filters.end?.getTime() === initialFilterEnd.getTime() &&
    filters.categoryIds.length === 0 &&
    filters.text === "";

  const { data = initial, isFetching } = useQuery<VariablePage>({
    queryKey: qk.variable.list({
      start: filters.start?.toISOString() ?? null,
      end: filters.end?.toISOString() ?? null,
      categoryIds: filters.categoryIds,
      text: filters.text,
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
          q: filters.text,
          page,
          pageSize: PAGE_SIZE,
        })}`,
        { signal, dateKeys: VARIABLE_DATE_KEYS },
      ),
    ...(isInitialKey ? { initialData: initial } : {}),
  });

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  const isInitialFilterKey =
    filters.start?.getTime() === initialFilterStart.getTime() &&
    filters.end?.getTime() === initialFilterEnd.getTime() &&
    filters.categoryIds.length === 0 &&
    filters.text === "";

  const { data: summary = initialSummary, isFetching: isSummaryFetching } =
    useQuery<VariableRangeSummaryData>({
      queryKey: qk.variable.summary({
        start: filters.start?.toISOString() ?? null,
        end: filters.end?.toISOString() ?? null,
        categoryIds: filters.categoryIds,
        text: filters.text,
      }),
      queryFn: ({ signal }) =>
        getInternal<VariableRangeSummaryData>(
          `/api/internal/variable/summary${toQuery({
            start: filters.start?.toISOString() ?? null,
            end: filters.end?.toISOString() ?? null,
            cat: filters.categoryIds,
            q: filters.text,
          })}`,
          { signal, dateKeys: VARIABLE_DATE_KEYS },
        ),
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
    if (next.start && next.start.getTime() !== initialFilterStart.getTime()) {
      params.set("start", next.start.toISOString().slice(0, 10));
    }
    if (next.end && next.end.getTime() !== initialFilterEnd.getTime()) {
      params.set("end", next.end.toISOString().slice(0, 10));
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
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
          description="Everyday purchases. Tap + to add one, or press N."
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
          {data.total === 0
            ? "No matches"
            : `${data.total} ${data.total === 1 ? "expense" : "expenses"} · page ${page} of ${totalPages}`}
          {isFetching ? " · updating…" : null}
        </span>
      </div>

      <div className="rise-in" style={{ animationDelay: "200ms" }}>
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
          emptyMessage={
            filters.start ||
            filters.end ||
            filters.categoryIds.length > 0 ||
            filters.text
              ? "Nothing matches those filters. Loosen them or clear them out."
              : "Nothing logged yet. Tap + to add your first expense."
          }
        />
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
            <span className="whitespace-nowrap px-1 text-sm tabular-nums text-(--text)">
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
