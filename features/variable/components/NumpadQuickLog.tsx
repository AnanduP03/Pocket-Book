"use client";

import { useLocalStorageRaw } from "@/lib/hooks/use-local-storage";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Delete, Zap } from "lucide-react";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLogExpense } from "../hooks/use-log-expense";
import {
  entryToPaise,
  formatEntry,
  pressEntryKey,
  type EntryKey,
} from "../lib/amount-entry";
import {
  rankByRecent,
  useRecentCategories,
} from "../lib/use-recent-categories";
import {
  currencySymbol,
  formatCurrency,
  fractionDigitsFor,
} from "@/lib/format/money";
import { DEFAULT_TIME_ZONE } from "@/lib/format/date";
import { StarterCategoriesEmpty } from "./StarterCategoriesEmpty";
import { cn } from "@/lib/utils";
import { normalizeNote } from "../lib/normalize-note";
import type { PlainCategory } from "@/db/repositories/categories";
import type { PlainQuickPreset } from "@/db/repositories/settings";

const LAST_CATEGORY_KEY = "pocketbook:last-variable-category";

type Props = {
  categories: PlainCategory[];
  defaultCurrency: string;
  defaultLocale: string;
  presets?: PlainQuickPreset[];
  /** Settings time zone: "today" / "yesterday" are the user's dates. */
  timeZone?: string | undefined;
  /** Called after a successful log (sheet should close on this signal). */
  onLogged: () => void;
};

const ROW_KEYS: Array<Exclude<EntryKey, ".">> = [
  1,
  2,
  3,
  4,
  5,
  6,
  7,
  8,
  9,
  "00",
  0,
  "back",
];

/**
 * Mobile-first numpad-driven quick-log. Replaces the keyboard form behind the
 * global FAB on phone-sized viewports.
 *
 * State:
 *   - amount held as the typed string, converted to minor units at the
 *     edge. The decimal key only appears for currencies with fractional
 *     units (INR is whole-rupee here, so it is hidden).
 *
 * Layout (top to bottom): big amount display · top-3 category chips with
 * "More" expander · 4×3 numpad · primary "Log expense" button. Designed so
 * the user's thumb never travels far from the bottom of the sheet.
 */
export function NumpadQuickLog({
  categories,
  defaultCurrency,
  defaultLocale,
  presets,
  timeZone = DEFAULT_TIME_ZONE,
  onLogged,
}: Props) {
  const logExpense = useLogExpense(timeZone);
  const [daysAgo, setDaysAgo] = useState<0 | 1>(0);
  const allowDecimal = fractionDigitsFor(defaultCurrency) > 0;
  const symbol = currencySymbol(defaultCurrency, defaultLocale);
  const { recent, recordUse } = useRecentCategories();
  const variableCats = useMemo(
    () => categories.filter((c) => c.type === "Variable"),
    [categories],
  );
  // Rank by recent usage; the user's "usuals" come first.
  const rankedCats = useMemo(
    () => rankByRecent(variableCats, recent),
    [variableCats, recent],
  );
  const top3 = useMemo(() => rankedCats.slice(0, 3), [rankedCats]);
  const validPresets = useMemo(() => {
    if (!presets || presets.length === 0) return [];
    const variableIds = new Set(variableCats.map((c) => c.id));
    return presets.filter(
      (p) =>
        p.amountPaise > 0 &&
        p.label.length > 0 &&
        variableIds.has(p.categoryId),
    );
  }, [presets, variableCats]);
  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c] as const)),
    [categories],
  );

  const [entry, setEntry] = useState("");
  const amountPaise = entryToPaise(entry);
  const [label, setLabel] = useState("");

  const [picked, setCategoryId] = useState<string>("");
  const savedCategory = useLocalStorageRaw(LAST_CATEGORY_KEY);
  // Explicit pick wins, then the last-used category, then the most recent
  // one. With no history, nothing is picked: guessing filed expenses under
  // whichever category sorted first.
  const categoryId =
    [picked, savedCategory, ...recent].find(
      (id) => id && variableCats.some((c) => c.id === id),
    ) ?? "";
  const [showAll, setShowAll] = useState(false);

  const rupeeFormatter = useMemo(
    () => new Intl.NumberFormat(defaultLocale),
    [defaultLocale],
  );

  function pressKey(k: EntryKey) {
    if (k === "." && !allowDecimal) return;
    setEntry((s) => pressEntryKey(s, k));
  }

  const displayAmount = formatEntry(entry, rupeeFormatter.format);
  const spokenAmount =
    amountPaise > 0
      ? formatCurrency(amountPaise, defaultCurrency, defaultLocale)
      : "No amount entered";

  // Optimistic: record the log, reset the form and close the sheet right
  // away. The hook's toast reports saved (with Undo) / queued offline / failed
  // (with Retry), so the user never waits on the network to keep going.
  function commit(amount: number, catId: string, note: string | null) {
    const cat = variableCats.find((c) => c.id === catId);
    logExpense({
      amountPaise: amount,
      categoryId: catId,
      categoryName: cat?.name,
      currency: defaultCurrency,
      note,
      daysAgo,
    });
    try {
      window.localStorage.setItem(LAST_CATEGORY_KEY, catId);
    } catch {
      /* ignore */
    }
    recordUse(catId);
    setEntry("");
    setLabel("");
    setDaysAgo(0);
    onLogged();
  }

  function submit() {
    if (amountPaise <= 0) {
      toast.error("Enter an amount");
      return;
    }
    if (!categoryId) {
      toast.error("Pick a category");
      return;
    }
    commit(amountPaise, categoryId, normalizeNote(label));
  }

  function logPreset(p: PlainQuickPreset) {
    commit(p.amountPaise, p.categoryId, null);
  }

  if (variableCats.length === 0) {
    return (
      <StarterCategoriesEmpty
        hasAnyCategory={categories.length > 0}
        onNavigate={onLogged}
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* Amount, date, label and categories scroll; the numpad and the
          submit button stay pinned so they are always reachable. */}
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain [&>*]:shrink-0">
        <div className="flex items-baseline justify-center gap-2 py-2 text-(--text)">
          <span className="font-display text-3xl text-(--muted)" aria-hidden>
            {symbol}
          </span>
          <span
            role="status"
            aria-live="polite"
            aria-atomic="true"
            aria-label={`Amount: ${spokenAmount}`}
            className="font-display text-5xl pb-num tracking-tight"
          >
            {displayAmount}
          </span>
          {allowDecimal ? (
            <button
              type="button"
              onClick={() => pressKey(".")}
              aria-label="Decimal point"
              className="ml-1 flex h-11 w-11 items-center justify-center self-center rounded-full bg-(--surface-2)/60 font-display text-xl text-(--muted) transition-colors active:scale-[0.97] active:bg-(--surface-2)"
            >
              .
            </button>
          ) : null}
        </div>

        <div
          role="radiogroup"
          aria-label="Date"
          className="flex justify-center gap-1.5"
        >
          {([0, 1] as const).map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={daysAgo === d}
              onClick={() => setDaysAgo(d)}
              className={cn(
                "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium transition-colors active:scale-[0.97]",
                daysAgo === d
                  ? "border-(--accent) bg-(--accent)/30 text-(--text)"
                  : "border-(--border) bg-(--surface-2)/40 text-(--muted)",
              )}
            >
              {d === 0 ? "Today" : "Yesterday"}
            </button>
          ))}
        </div>

        <Input
          type="text"
          inputMode="text"
          autoComplete="off"
          maxLength={280}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              (e.target as HTMLInputElement).blur();
            }
          }}
          placeholder="Add a label (optional)"
          aria-label="Label"
        />

        {/* Category first: it's required for the amount being typed, while
            presets are an optional shortcut, so they give way on short screens. */}
        {!showAll ? (
          <div
            role="radiogroup"
            aria-label="Category"
            // One row that scrolls sideways: wrapping pushed the second row
            // under the numpad, inside a scroll area with no visible edge.
            className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]"
          >
            {top3.map((c) => {
              const active = categoryId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setCategoryId(c.id)}
                  className={cn(
                    "inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3 text-sm font-medium transition-colors active:scale-[0.97]",
                    active
                      ? "border-(--accent) bg-(--accent)/30 text-(--text)"
                      : "border-(--border) bg-(--surface-2)/40 text-(--muted)",
                  )}
                >
                  <CategoryIcon name={c.icon} color={c.color} size="sm" />
                  {c.name}
                </button>
              );
            })}
            {variableCats.length > top3.length ? (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-dashed border-(--control-border) px-3 text-sm text-(--muted) transition-colors active:scale-[0.97]"
              >
                More →
              </button>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="eyebrow text-(--muted)">
                All categories
              </span>
              <button
                type="button"
                onClick={() => setShowAll(false)}
                className="text-xs text-(--muted) underline-offset-2 hover:underline"
              >
                Show fewer
              </button>
            </div>
            <div className="grid max-h-[180px] grid-cols-3 gap-2 overflow-y-auto">
              {rankedCats.map((c) => {
                const active = categoryId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCategoryId(c.id);
                      setShowAll(false);
                    }}
                    className={cn(
                      "flex min-h-11 items-center justify-center gap-1.5 rounded-input border px-2 text-xs font-medium transition-colors active:scale-[0.97]",
                      active
                        ? "border-(--accent) bg-(--accent)/30 text-(--text)"
                        : "border-(--border) bg-(--surface-2)/40 text-(--muted)",
                    )}
                  >
                    <CategoryIcon name={c.icon} color={c.color} size="sm" />
                    <span className="truncate">{c.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {validPresets.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5 eyebrow text-(--muted)">
              <Zap className="h-3 w-3 text-(--accent-text)" aria-hidden /> Quick
              log
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {validPresets.map((p) => {
                const cat = categoryById.get(p.categoryId);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => logPreset(p)}
                    className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-(--border) bg-(--surface-2)/60 px-3 py-2 text-sm font-medium text-(--text) transition-transform active:scale-[0.97] disabled:opacity-50"
                  >
                    {cat ? (
                      <CategoryIcon
                        name={cat.icon}
                        color={cat.color}
                        size="sm"
                      />
                    ) : null}
                    <span>{p.label}</span>
                    <span className="pb-num text-(--muted)">
                      {formatCurrency(
                        p.amountPaise,
                        defaultCurrency,
                        defaultLocale,
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 flex-col gap-2">
        <div className="grid grid-cols-3 gap-2" aria-label="Numpad">
          {ROW_KEYS.map((k) => {
            if (k === "back") {
              return (
                <button
                  key="back"
                  type="button"
                  onClick={() => pressKey("back")}
                  aria-label="Delete last digit"
                  className="flex h-11 items-center justify-center rounded-input bg-(--surface-2)/60 text-(--muted) transition-colors active:scale-[0.97] active:bg-(--surface-2)"
                >
                  <Delete className="h-5 w-5" aria-hidden />
                </button>
              );
            }
            return (
              <button
                key={k}
                type="button"
                onClick={() => pressKey(k)}
                className={cn(
                  "h-11 rounded-input bg-(--surface-2)/60 font-display text-(--text) pb-num transition-colors active:scale-[0.97] active:bg-(--surface-2)",
                  k === "00" ? "text-xl" : "text-2xl",
                )}
              >
                {k}
              </button>
            );
          })}
        </div>

        <Button
          type="button"
          onClick={submit}
          disabled={amountPaise <= 0 || !categoryId}
          className="h-12 w-full text-base"
        >
          {/* Say why it's disabled rather than only fading it. */}
          {amountPaise <= 0 ? (
            "Enter an amount"
          ) : !categoryId ? (
            "Pick a category"
          ) : (
            <>
              <Check className="h-4 w-4" aria-hidden />
              Log expense
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
