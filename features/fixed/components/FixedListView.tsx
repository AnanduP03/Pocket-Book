"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/PageHeader";
import { ConfirmDialog } from "@/features/shared/components/ConfirmDialog";
import { FixedForm } from "./FixedForm";
import { FixedList } from "./FixedList";
import { FixedHistorySheet } from "./FixedHistorySheet";
import { MonthlySummary } from "./MonthlySummary";
import { AnnualSummary } from "./AnnualSummary";
import { AutoDebitBanner } from "./AutoDebitBanner";
import { AutoDebitReviewSheet } from "./AutoDebitReviewSheet";
import { FilterBar, type FixedFiltersState } from "./FilterBar";
import {
  confirmAutoDebitAction,
  deleteFixedAction,
  fetchAutoDebitNeedsConfirm,
  fetchFixed,
  fetchFixedMonthPayments,
  markPaidAction,
  setActiveAction,
  skipCycleAction,
  unmarkPaidAction,
  unskipCycleAction,
} from "../actions";
import { useFixedOptimisticMutation } from "../hooks/use-fixed-optimistic-mutation";
import { groupByStatus, type StatusGroups } from "../lib/group-by-status";
import { heroViewModel } from "../lib/hero-view-model";
import { frequencyBucket } from "../lib/frequency";
import { utcMidnight } from "@/lib/format/date";
import type { PlainCategory } from "@/db/repositories/categories";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import type { PlainPayment } from "@/db/repositories/payments";

type Props = {
  initial: PlainFixedExpense[];
  initialAutoDebit: PlainFixedExpense[];
  initialMonthPayments: PlainPayment[];
  categories: PlainCategory[];
  defaultCurrency: string;
  defaultLocale: string;
};

type FormState =
  | { mode: "create" }
  | { mode: "edit"; fixed: PlainFixedExpense }
  | null;

const EMPTY_GROUPS = (): StatusGroups => ({
  overdue: [],
  skipped: [],
  upcoming: [],
  paid: [],
  paused: [],
  ended: [],
});

export function FixedListView({
  initial,
  initialAutoDebit,
  initialMonthPayments,
  categories,
  defaultCurrency,
  defaultLocale,
}: Props) {
  const queryClient = useQueryClient();
  const [formState, setFormState] = useState<FormState>(null);
  const [history, setHistory] = useState<PlainFixedExpense | null>(null);
  const [deleting, setDeleting] = useState<PlainFixedExpense | null>(null);
  const [autoDebitReviewOpen, setAutoDebitReviewOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [filters, setFiltersState] = useState<FixedFiltersState>(() => {
    const cat = searchParams.get("cat");
    const q = searchParams.get("q");
    const st = searchParams.get("st");
    const fq = searchParams.get("fq");
    return {
      categoryIds: cat ? cat.split(",").filter(Boolean) : [],
      text: q ?? "",
      statuses: st
        ? (st.split(",").filter(Boolean) as FixedFiltersState["statuses"])
        : [],
      frequencies: fq
        ? (fq.split(",").filter(Boolean) as FixedFiltersState["frequencies"])
        : [],
    };
  });
  const setFilters = (next: FixedFiltersState) => {
    setFiltersState(next);
    const params = new URLSearchParams();
    if (next.categoryIds.length > 0)
      params.set("cat", next.categoryIds.join(","));
    if (next.text) params.set("q", next.text);
    if (next.statuses.length > 0) params.set("st", next.statuses.join(","));
    if (next.frequencies.length > 0)
      params.set("fq", next.frequencies.join(","));
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const { data: items = initial } = useQuery<PlainFixedExpense[]>({
    queryKey: ["fixed"],
    queryFn: fetchFixed,
    initialData: initial,
  });

  const { data: pendingAutoDebit = initialAutoDebit } = useQuery<
    PlainFixedExpense[]
  >({
    queryKey: ["auto-debit"],
    queryFn: fetchAutoDebitNeedsConfirm,
    initialData: initialAutoDebit,
  });

  const fixedIds = useMemo(() => items.map((f) => f.id), [items]);
  const { data: monthPayments = initialMonthPayments } = useQuery<
    PlainPayment[]
  >({
    queryKey: ["fixed-payments"],
    queryFn: () => fetchFixedMonthPayments(fixedIds),
    initialData: initialMonthPayments,
  });

  const filtered = useMemo(() => {
    const text = filters.text.trim().toLowerCase();
    const cats = new Set(filters.categoryIds);
    const freqs = new Set(filters.frequencies);
    return items.filter((f) => {
      if (cats.size > 0 && !cats.has(f.categoryId)) return false;
      if (text && !f.name.toLowerCase().includes(text)) return false;
      if (
        freqs.size > 0 &&
        !freqs.has(frequencyBucket(f.intervalUnit, f.intervalValue))
      )
        return false;
      return true;
    });
  }, [items, filters]);

  const groups = useMemo(() => groupByStatus(filtered), [filtered]);

  // The status filter hides whole sections rather than filtering rows:
  // "Upcoming" covers overdue + upcoming + skipped, "Paid" the paid group,
  // "Ended" the ended + paused groups. No selection means show everything.
  const visibleGroups = useMemo(() => {
    if (filters.statuses.length === 0) return groups;
    const showUpcoming = filters.statuses.includes("upcoming");
    const showPaid = filters.statuses.includes("paid");
    const showEnded = filters.statuses.includes("ended");
    const out = EMPTY_GROUPS();
    if (showUpcoming) {
      out.overdue = groups.overdue;
      out.skipped = groups.skipped;
      out.upcoming = groups.upcoming;
    }
    if (showPaid) out.paid = groups.paid;
    if (showEnded) {
      out.paused = groups.paused;
      out.ended = groups.ended;
    }
    return out;
  }, [groups, filters.statuses]);

  const vm = useMemo(
    () => heroViewModel(items, monthPayments),
    [items, monthPayments],
  );

  const confirmAutoDebitMutation = useMutation({
    mutationFn: (ids: string[]) => confirmAutoDebitAction(ids),
    onSuccess: async (res) => {
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(
        `Confirmed ${res.data.confirmed} auto-debit${res.data.confirmed === 1 ? "" : "s"}`,
      );
      await queryClient.invalidateQueries({ queryKey: ["fixed"] });
      await queryClient.invalidateQueries({ queryKey: ["auto-debit"] });
    },
  });

  const markPaidMutation = useFixedOptimisticMutation(
    {
      mutationFn: markPaidAction,
      busyId: (id: string) => id,
      patch: (_id, f) => ({ ...f, lastPaidDate: utcMidnight(new Date()) }),
      successMessage: "Marked paid",
      errorMessage: "Couldn't mark paid — try again",
    },
    setBusyId,
  );

  const unmarkPaidMutation = useFixedOptimisticMutation(
    {
      mutationFn: unmarkPaidAction,
      busyId: (id: string) => id,
      patch: (_id, f) => ({ ...f, lastPaidDate: null }),
      successMessage: "Latest payment removed",
      errorMessage: "Couldn't undo payment",
    },
    setBusyId,
  );

  const skipCycleMutation = useFixedOptimisticMutation(
    {
      mutationFn: skipCycleAction,
      busyId: (id: string) => id,
      patch: (_id, f) => f,
      successMessage: "Skipped this cycle",
      errorMessage: "Couldn't skip cycle",
    },
    setBusyId,
  );

  const unskipCycleMutation = useFixedOptimisticMutation(
    {
      mutationFn: unskipCycleAction,
      busyId: (id: string) => id,
      patch: (_id, f) => f,
      successMessage: "Skip undone",
      errorMessage: "Couldn't undo skip",
    },
    setBusyId,
  );

  const deleteWithUndo = (item: PlainFixedExpense) => {
    queryClient.cancelQueries({ queryKey: ["fixed"] });
    const prevFixed =
      queryClient.getQueryData<PlainFixedExpense[]>(["fixed"]) ?? null;
    const prevAutoDebit =
      queryClient.getQueryData<PlainFixedExpense[]>(["auto-debit"]) ?? null;

    if (prevFixed) {
      queryClient.setQueryData<PlainFixedExpense[]>(
        ["fixed"],
        prevFixed.filter((f) => f.id !== item.id),
      );
    }
    if (prevAutoDebit) {
      queryClient.setQueryData<PlainFixedExpense[]>(
        ["auto-debit"],
        prevAutoDebit.filter((f) => f.id !== item.id),
      );
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      if (cancelled) return;
      const res = await deleteFixedAction(item.id);
      if (!res.ok) {
        if (prevFixed) queryClient.setQueryData(["fixed"], prevFixed);
        if (prevAutoDebit)
          queryClient.setQueryData(["auto-debit"], prevAutoDebit);
        toast.error(res.error.message);
      }
      await queryClient.invalidateQueries({ queryKey: ["fixed"] });
      await queryClient.invalidateQueries({ queryKey: ["auto-debit"] });
      await queryClient.invalidateQueries({ queryKey: ["fixed-payments"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard", "charts"] });
    }, 6000);

    toast(`Deleted "${item.name}"`, {
      duration: 6000,
      action: {
        label: "Undo",
        onClick: () => {
          cancelled = true;
          clearTimeout(timer);
          if (prevFixed) queryClient.setQueryData(["fixed"], prevFixed);
          if (prevAutoDebit)
            queryClient.setQueryData(["auto-debit"], prevAutoDebit);
        },
      },
    });
  };

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      setActiveAction(id, isActive),
    onMutate: ({ id }) => setBusyId(id),
    onSettled: async () => {
      setBusyId(null);
      await queryClient.invalidateQueries({ queryKey: ["fixed"] });
      await queryClient.invalidateQueries({ queryKey: ["auto-debit"] });
    },
    onSuccess: (res) => {
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(res.data.isActive ? "Activated" : "Paused");
    },
  });

  const hasNoFixedCategories =
    categories.filter((c) => c.type === "Fixed").length === 0;
  const filtersActive =
    filters.categoryIds.length > 0 ||
    filters.text.length > 0 ||
    filters.statuses.length > 0 ||
    filters.frequencies.length > 0;
  const showEmptyPageCta = items.length === 0 && !filtersActive;

  const billActions = {
    onEdit: (f: PlainFixedExpense) => setFormState({ mode: "edit", fixed: f }),
    onHistory: (f: PlainFixedExpense) => setHistory(f),
    onMarkPaid: (f: PlainFixedExpense) => markPaidMutation.mutate(f.id),
    onUnmarkPaid: (f: PlainFixedExpense) => unmarkPaidMutation.mutate(f.id),
    onSkip: (f: PlainFixedExpense) => skipCycleMutation.mutate(f.id),
    onUnskip: (f: PlainFixedExpense) => unskipCycleMutation.mutate(f.id),
    onToggleActive: (f: PlainFixedExpense) =>
      toggleActiveMutation.mutate({ id: f.id, isActive: !f.isActive }),
    onDelete: (f: PlainFixedExpense) => setDeleting(f),
  };

  return (
    <div className="flex flex-col gap-6 pb-20">
      <div className="rise-in" style={{ animationDelay: "0ms" }}>
        <PageHeader
          eyebrow="Commitments"
          title="Fixed expenses"
          description="Recurring bills, subscriptions, and rent. Mark them paid each cycle so the dashboard knows what's still owed."
          action={
            <Button
              onClick={() => setFormState({ mode: "create" })}
              disabled={hasNoFixedCategories}
            >
              <Plus className="h-4 w-4" aria-hidden /> New
            </Button>
          }
        />
      </div>

      <div className="rise-in" style={{ animationDelay: "30ms" }}>
        <MonthlySummary
          vm={vm}
          currency={defaultCurrency}
          locale={defaultLocale}
        />
      </div>

      {pendingAutoDebit.length > 0 ? (
        <div className="rise-in" style={{ animationDelay: "60ms" }}>
          <AutoDebitBanner
            pending={pendingAutoDebit}
            busy={confirmAutoDebitMutation.isPending}
            onConfirm={() =>
              confirmAutoDebitMutation.mutate(pendingAutoDebit.map((f) => f.id))
            }
            onReview={() => setAutoDebitReviewOpen(true)}
            currency={defaultCurrency}
            locale={defaultLocale}
          />
        </div>
      ) : null}

      <div className="rise-in" style={{ animationDelay: "90ms" }}>
        <FilterBar
          filters={filters}
          onChange={setFilters}
          categories={categories}
        />
      </div>

      <div className="rise-in" style={{ animationDelay: "150ms" }}>
        <FixedList
          groups={visibleGroups}
          categories={categories}
          currency={defaultCurrency}
          locale={defaultLocale}
          busyId={busyId}
          emptyMessage={
            filtersActive
              ? "Nothing matches those filters."
              : "No bills tracked yet. Add a recurring expense and we'll surface what's due, what's overdue, and what's still ahead."
          }
          {...billActions}
        />
      </div>

      <div className="rise-in" style={{ animationDelay: "210ms" }}>
        <AnnualSummary
          annual={vm.annual}
          categories={categories}
          currency={defaultCurrency}
          locale={defaultLocale}
        />
      </div>

      {showEmptyPageCta ? (
        <div className="flex justify-center">
          <Button
            type="button"
            onClick={() => setFormState({ mode: "create" })}
            disabled={hasNoFixedCategories}
          >
            <Plus className="h-4 w-4" aria-hidden /> Add your first bill
          </Button>
        </div>
      ) : null}

      <FixedForm
        open={formState !== null}
        onOpenChange={(open) => {
          if (!open) setFormState(null);
        }}
        categories={categories}
        defaultCurrency={defaultCurrency}
        defaultLocale={defaultLocale}
        {...(formState?.mode === "edit" ? { fixed: formState.fixed } : {})}
      />

      <FixedHistorySheet
        open={Boolean(history)}
        onOpenChange={(open) => {
          if (!open) setHistory(null);
        }}
        fixed={history}
        currency={defaultCurrency}
        locale={defaultLocale}
      />

      <AutoDebitReviewSheet
        open={autoDebitReviewOpen}
        onOpenChange={setAutoDebitReviewOpen}
        pending={pendingAutoDebit}
        currency={defaultCurrency}
        locale={defaultLocale}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={`Delete ${deleting?.name ?? "fixed expense"}?`}
        description="Payment history will also be removed."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (deleting) {
            const target = deleting;
            setDeleting(null);
            deleteWithUndo(target);
          }
        }}
      />
    </div>
  );
}
