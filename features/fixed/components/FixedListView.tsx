"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { invalidateFor, qk } from "@/lib/query-keys";
import { useUndoableDelete } from "@/lib/hooks/use-undoable-delete";
import { toast } from "sonner";
import { Plus, Repeat } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { upcomingBills } from "@/features/dashboard/lib/upcoming-bills";
import { FixedList, settledLabel } from "./FixedList";
import { FixedHistorySheet } from "./FixedHistorySheet";
import { MonthlySummary } from "./MonthlySummary";
import { AutoDebitBanner } from "./AutoDebitBanner";
import { AutoDebitReviewSheet } from "./AutoDebitReviewSheet";
import { MissedPaymentsCard } from "./MissedPaymentsCard";
import { RecordPaymentSheet, type RecordPaymentTarget } from "./RecordPaymentSheet";
import type { MissedPayment } from "../lib/missed-cycles";
import { FilterBar, type FixedFiltersState } from "./FilterBar";
import {
  confirmAutoDebitAction,
  deleteFixedAction,
  fetchAutoDebitNeedsConfirm,
  fetchFixed,
  fetchFixedMonthPayments,
  fetchMissedPayments,
  markPaidAction,
  setActiveAction,
  skipCycleAction,
  unmarkPaidAction,
  unskipCycleAction,
} from "../actions";
import { useFixedOptimisticMutation } from "../hooks/use-fixed-optimistic-mutation";
import { groupByStatus, type StatusGroups } from "../lib/group-by-status";
import { recurringCost } from "../lib/recurring-cost";
import { heroViewModel } from "../lib/hero-view-model";
import { frequencyBucket } from "../lib/frequency";
import { DEFAULT_TIME_ZONE, todayInTimeZone } from "@/lib/format/date";
import type { PlainCategory } from "@/db/repositories/categories";
import type { PlainFixedExpense } from "@/db/repositories/fixed";
import type { PlainPayment } from "@/db/repositories/payments";

// The add/edit sheet is closed on first paint. Loading it as its own
// client chunk keeps the form stack (react-hook-form, zod, resolvers)
// out of this page's entry scripts; it is fetched right after hydration.
const FixedForm = dynamic(() => import("./FixedForm").then((m) => m.FixedForm), {
  ssr: false,
});

type Props = {
  initial: PlainFixedExpense[];
  initialAutoDebit: PlainFixedExpense[];
  initialMonthPayments: PlainPayment[];
  initialMissed: MissedPayment[];
  categories: PlainCategory[];
  defaultCurrency: string;
  defaultLocale: string;
  /** Settings time zone: optimistic "paid today" uses the user's date. */
  timeZone?: string;
  /** Server-rendered header extra (the phone profile button). */
  headerAction?: React.ReactNode;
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
  initialMissed,
  categories,
  defaultCurrency,
  defaultLocale,
  timeZone = DEFAULT_TIME_ZONE,
  headerAction,
}: Props) {
  const queryClient = useQueryClient();
  const [history, setHistory] = useState<PlainFixedExpense | null>(null);
  const [autoDebitReviewOpen, setAutoDebitReviewOpen] = useState(false);
  const [recording, setRecording] = useState<RecordPaymentTarget | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const pathname = usePathname();
  const searchParams = useSearchParams();
  // ?new=1 (from onboarding) opens the new-bill form straight away.
  const [formState, setFormState] = useState<FormState>(() =>
    searchParams.get("new") === "1" ? { mode: "create" } : null,
  );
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
    // Filtering is client-side; native history keeps the URL in step
    // without re-running the server page.
    window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
  };

  const { data: items = initial } = useQuery<PlainFixedExpense[]>({
    queryKey: qk.fixed.list,
    queryFn: fetchFixed,
    initialData: initial,
  });

  const { data: pendingAutoDebit = initialAutoDebit } = useQuery<
    PlainFixedExpense[]
  >({
    queryKey: qk.fixed.autoDebit,
    queryFn: fetchAutoDebitNeedsConfirm,
    initialData: initialAutoDebit,
  });

  const { data: missed = initialMissed } = useQuery<MissedPayment[]>({
    queryKey: qk.fixed.missed,
    queryFn: fetchMissedPayments,
    initialData: initialMissed,
  });

  // The ids are part of the key, so adding / deleting a bill refetches the
  // month's payments for the right set instead of reusing a stale entry.
  const fixedIds = useMemo(() => items.map((f) => f.id), [items]);
  const initialIdsKey = useMemo(
    () => initial.map((f) => f.id).sort().join(","),
    [initial],
  );
  const isInitialIds = [...fixedIds].sort().join(",") === initialIdsKey;
  const { data: monthPayments = initialMonthPayments } = useQuery<
    PlainPayment[]
  >({
    queryKey: qk.fixed.payments("current", fixedIds),
    queryFn: () => fetchFixedMonthPayments(fixedIds),
    ...(isInitialIds
      ? { initialData: initialMonthPayments }
      : { placeholderData: keepPreviousData }),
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

  // The user's calendar day, not the server's/UTC: a bill due today must
  // read as due in IST between 00:00 and 05:30 too.
  const todayMs = todayInTimeZone(timeZone).getTime();
  const today = useMemo(() => new Date(todayMs), [todayMs]);
  const groups = useMemo(() => groupByStatus(filtered, today), [filtered, today]);
  const cost = useMemo(() => recurringCost(items, today), [items, today]);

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
    () => heroViewModel(items, monthPayments, todayInTimeZone(timeZone)),
    [items, monthPayments, timeZone],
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
      await invalidateFor(queryClient, "fixed");
    },
  });

  const markPaidMutation = useFixedOptimisticMutation(
    {
      mutationFn: (id: string) => markPaidAction(id),
      busyId: (id: string) => id,
      patch: (_id, f) => ({ ...f, lastPaidDate: todayInTimeZone(timeZone) }),
      successMessage: "Marked paid",
      errorMessage: "Couldn't mark it paid. Try again.",
      undo: (id: string) => unmarkPaidAction(id),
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

  // Deleting a bill also removes its payment history, which a re-create
  // can't bring back, so the delete is deferred for the undo window and
  // flushed early if the page is hidden / closed.
  const { deleteOne } = useUndoableDelete<PlainFixedExpense>({
    keys: [qk.fixed.list, qk.fixed.autoDebit],
    domains: ["fixed"],
    action: deleteFixedAction,
    label: (f) => `Deleted "${f.name}"`,
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      setActiveAction(id, isActive),
    onMutate: ({ id }) => setBusyId(id),
    onSettled: async () => {
      setBusyId(null);
      await invalidateFor(queryClient, "fixed");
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

  const billActions = {
    onEdit: (f: PlainFixedExpense) => setFormState({ mode: "edit", fixed: f }),
    onHistory: (f: PlainFixedExpense) => setHistory(f),
    onMarkPaid: (f: PlainFixedExpense) => markPaidMutation.mutate(f.id),
    onPayOther: (f: PlainFixedExpense) =>
      setRecording({
        fixedExpenseId: f.id,
        name: f.name,
        amountPaise: f.amountPaise,
        missedCycleStart: null,
        cardName: null,
      }),
    onUnmarkPaid: (f: PlainFixedExpense) => unmarkPaidMutation.mutate(f.id),
    onSkip: (f: PlainFixedExpense) => skipCycleMutation.mutate(f.id),
    onUnskip: (f: PlainFixedExpense) => unskipCycleMutation.mutate(f.id),
    onToggleActive: (f: PlainFixedExpense) =>
      toggleActiveMutation.mutate({ id: f.id, isActive: !f.isActive }),
    onDelete: (f: PlainFixedExpense) => deleteOne(f),
  };

  // One set of numbers and words for the header line, the status chips and
  // the section titles (they used to say 4 / 5 unpaid and ended / paused).
  const unpaidCount =
    groups.overdue.length + groups.upcoming.length + groups.skipped.length;
  const settledCount = groups.paused.length + groups.ended.length;
  const settledWord = settledLabel(groups);
  const headerCaption = [
    groups.overdue.length > 0 ? `${groups.overdue.length} due now` : null,
    unpaidCount > 0 ? `${unpaidCount} unpaid` : null,
    groups.paid.length > 0 ? `${groups.paid.length} paid` : null,
    settledCount > 0 ? `${settledCount} ${settledWord.toLowerCase()}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const nextBill = upcomingBills(items, todayInTimeZone(timeZone), {
    limit: 1,
  })[0];

  return (
    <div className="flex flex-col gap-5 pb-20">
      <header className="rise-in flex flex-col gap-1">
        <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-3xl tracking-tight text-(--text)">
            Bills
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {/* Labelled, unlike the bare "+" that logs a spend, so the two
              add actions on this screen can't be mistaken for each other. */}
          <Button
            onClick={() => setFormState({ mode: "create" })}
            disabled={hasNoFixedCategories}
          >
            <Plus className="h-4 w-4" aria-hidden /> New bill
          </Button>
          {headerAction}
        </div>
        </div>
        {headerCaption ? (
          <p className="pb-num text-sm text-(--muted)">{headerCaption}</p>
        ) : null}
      </header>

      <div className="rise-in" style={{ animationDelay: "30ms" }}>
        <MonthlySummary
          vm={vm}
          next={nextBill}
          today={today}
          cost={cost}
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

      {missed.length > 0 ? (
        <div className="rise-in" style={{ animationDelay: "75ms" }}>
          <MissedPaymentsCard
            missed={missed}
            onRecord={(m) => setRecording({ ...m, missedCycleStart: m.cycleStart })}
            currency={defaultCurrency}
            locale={defaultLocale}
          />
        </div>
      ) : null}

      <div className="rise-in" style={{ animationDelay: "90ms" }}>
        <FilterBar
          labels={{ ended: settledWord }}
          counts={{
            upcoming: unpaidCount,
            paid: groups.paid.length,
            ended: settledCount,
          }}
          filters={filters}
          onChange={setFilters}
          categories={categories}
          resultCount={Object.values(visibleGroups).reduce((n, g) => n + g.length, 0)}
        />
      </div>

      <div className="rise-in" style={{ animationDelay: "150ms" }}>
        <FixedList
          groups={visibleGroups}
          categories={categories}
          currency={defaultCurrency}
          locale={defaultLocale}
          today={today}
          busyId={busyId}
          empty={
            filtersActive ? (
              <EmptyState
                title="No bills match"
                description="Try fewer filters, or clear them to see every bill."
                action={
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() =>
                      setFilters({ categoryIds: [], text: "", statuses: [], frequencies: [] })
                    }
                  >
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<Repeat />}
                title="No bills yet"
                description={
                  hasNoFixedCategories
                    ? "Bills need a Fixed category first (Rent, EMI, Subscriptions). Add one in Categories."
                    : "Add rent, EMIs and subscriptions once. Pocketbook shows what's due, what's overdue and what's still ahead."
                }
                action={
                  hasNoFixedCategories ? (
                    <Button asChild variant="secondary">
                      <Link href="/categories">Open Categories</Link>
                    </Button>
                  ) : (
                    <Button type="button" onClick={() => setFormState({ mode: "create" })}>
                      <Plus className="h-4 w-4" aria-hidden /> Add your first bill
                    </Button>
                  )
                }
              />
            )
          }
          {...billActions}
        />
      </div>


      <FixedForm
        open={formState !== null}
        onOpenChange={(open) => {
          if (!open) setFormState(null);
        }}
        categories={categories}
        defaultCurrency={defaultCurrency}
        defaultLocale={defaultLocale}
        today={today}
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

      {recording ? (
        <RecordPaymentSheet
          key={`${recording.fixedExpenseId}:${String(recording.missedCycleStart)}`}
          target={recording}
          onOpenChange={(open) => {
            if (!open) setRecording(null);
          }}
          currency={defaultCurrency}
          locale={defaultLocale}
        />
      ) : null}

      <AutoDebitReviewSheet
        open={autoDebitReviewOpen}
        onOpenChange={setAutoDebitReviewOpen}
        pending={pendingAutoDebit}
        currency={defaultCurrency}
        locale={defaultLocale}
      />

    </div>
  );
}
