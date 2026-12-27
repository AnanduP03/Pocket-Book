"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Delete, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "@/components/ui/form-field";
import { MoneyInput } from "@/features/shared/components/MoneyInput";
import { DatePicker } from "@/features/shared/components/DatePicker";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import { useLocalStorageRaw, useMediaQuery, writeLocal } from "@/lib/hooks/use-local-storage";
import { bestCardToday } from "@/features/cards/lib/statement";
import type { CardOption } from "@/features/cards/lib/view";
import { groupForDay, groupsForExpense, type GroupOption } from "@/features/groups/lib/options";
import { useRecentGroups } from "@/features/groups/lib/use-recent-groups";
import { addUtcDays, todayInTimeZone } from "@/lib/format/date";
import { currencySymbol, formatCurrency, fractionDigitsFor } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import { DetailMenu } from "./DetailMenu";
import { TagInput } from "./TagInput";
import { StarterCategoriesEmpty } from "./StarterCategoriesEmpty";
import { entryToPaise, formatEntry, paiseToEntry, pressEntryKey, type EntryKey } from "../lib/amount-entry";
import { rankByRecent, useRecentCategories } from "../lib/use-recent-categories";
import { normalizeNote } from "../lib/normalize-note";
import { CARD_BY_CATEGORY_KEY, NO_CARD, parseCardMemory, rememberedCard } from "../lib/card-memory";
import type { PlainCategory } from "@/db/repositories/categories";
import type { PlainQuickPreset } from "@/db/repositories/settings";

export type ExpenseDraft = {
  amountPaise: number;
  /** Calendar date, UTC midnight. */
  date: Date;
  categoryId: string;
  note: string | null;
  tags: string[];
  /** Paid with this card; null = UPI, cash or bank. */
  cardId: string | null;
  /** What it was for (a trip, the bike); null = no group. */
  groupId: string | null;
};

type Props = {
  categories: PlainCategory[];
  currency: string;
  locale: string;
  timeZone: string;
  /** The expense being edited. Omitted when logging a new one. */
  initial?: ExpenseDraft | undefined;
  /** Categories to start a new log on, best first (last used, then
   *  recent); the first that still exists wins. Ignored when editing. */
  defaultCategoryIds?: Array<string | null | undefined> | undefined;
  /** One-tap amounts, offered only when logging. */
  presets?: PlainQuickPreset[] | undefined;
  onPreset?: ((p: PlainQuickPreset) => void) | undefined;
  tagSuggestions?: string[] | undefined;
  /** Cards for "Paid with"; the row shows only when there's one. */
  cards?: CardOption[] | undefined;
  /** The user's groups; the row shows only when there's one to pick. */
  groups?: GroupOption[] | undefined;
  /** The group whose page this was opened from: a new log starts in it. */
  pageGroupId?: string | null | undefined;
  submitLabel: string;
  pending?: boolean | undefined;
  error?: string | undefined;
  onSubmit: (draft: ExpenseDraft) => void;
  onDirtyChange?: ((dirty: boolean) => void) | undefined;
  /** Shown when there are no spending categories yet. */
  onNavigateAway?: (() => void) | undefined;
};

const ROW_KEYS: Array<Exclude<EntryKey, ".">> = [1, 2, 3, 4, 5, 6, 7, 8, 9, "00", 0, "back"];
const TOP_CATEGORIES = 3;
const NO_GROUP = "none";

const pill = (active: boolean) =>
  cn(
    "inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3 text-sm font-medium transition-colors active:scale-[0.97]",
    active
      ? "border-(--accent) bg-(--accent)/30 text-(--text)"
      : "border-(--border) bg-(--surface-2)/40 text-(--muted)",
  );

/**
 * The one way to enter an expense, used by Quick log and by editing an
 * expense on Spending, so both look and behave the same: amount (numpad on
 * phones, typed on wider screens), category, then the details that are
 * usually right already (day, paid with, group) as one row of menus, and a
 * label. The numpad and the button stay pinned; the rest scrolls.
 */
export function ExpenseEditor({
  categories,
  currency,
  locale,
  timeZone,
  initial,
  defaultCategoryIds = [],
  presets,
  onPreset,
  tagSuggestions = [],
  cards = [],
  groups = [],
  pageGroupId = null,
  submitLabel,
  pending = false,
  error,
  onSubmit,
  onDirtyChange,
  onNavigateAway,
}: Props) {
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const editing = initial !== undefined;
  const today = todayInTimeZone(timeZone);
  const yesterday = addUtcDays(today, -1);

  const variableCats = useMemo(() => categories.filter((c) => c.type === "Variable"), [categories]);
  const { recent } = useRecentCategories();
  const rankedCats = useMemo(() => rankByRecent(variableCats, recent), [variableCats, recent]);

  const [entry, setEntry] = useState(() => paiseToEntry(initial?.amountPaise ?? 0));
  const [date, setDate] = useState<Date>(() => initial?.date ?? today);
  const [pickingDate, setPickingDate] = useState(false);
  const [label, setLabel] = useState(initial?.note ?? "");
  const [picked, setPicked] = useState(initial?.categoryId ?? "");
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [showTags, setShowTags] = useState((initial?.tags.length ?? 0) > 0);
  const [showAll, setShowAll] = useState(false);
  /** undefined until the user taps a "Paid with" pill. */
  const [pickedCard, setPickedCard] = useState<string | null | undefined>(undefined);
  /** undefined until the user taps a group. */
  const [pickedGroup, setPickedGroup] = useState<string | null | undefined>(undefined);
  const cardMemoryRaw = useLocalStorageRaw(CARD_BY_CATEGORY_KEY);

  // An explicit pick wins, then the category this log starts on. With no
  // history nothing is picked: guessing files expenses in the wrong place.
  const categoryId =
    [picked, ...(editing ? [] : defaultCategoryIds)].find((id) => id && variableCats.some((c) => c.id === id)) ?? "";
  const amountPaise = entryToPaise(entry);

  // Paid with: an explicit tap wins; when editing, what it was; when
  // logging, how this category was paid last time.
  const cardMemory = parseCardMemory(cardMemoryRaw);
  const wantedCard =
    pickedCard !== undefined
      ? pickedCard
      : editing
        ? (initial?.cardId ?? null)
        : rememberedCard(cardMemory, categoryId, cards.map((c) => c.id));
  // A card removed since can still show on an old expense being edited.
  const cardId =
    wantedCard && (cards.some((c) => c.id === wantedCard) || wantedCard === initial?.cardId) ? wantedCard : null;
  const best = bestCardToday(cards, date);

  // Group: a tap wins; when editing, what it was; when logging, the one
  // being looked at, then the one whose dates cover the expense's day.
  const startGroup = editing ? (initial?.groupId ?? null) : (pageGroupId ?? groupForDay(groups, date));
  const wantedGroup = pickedGroup !== undefined ? pickedGroup : startGroup;
  const groupId = groups.some((g) => g.id === wantedGroup) ? (wantedGroup ?? null) : null;
  const recentGroups = useRecentGroups();
  const groupChoices = groupsForExpense(groups, { day: date, first: startGroup ?? groupForDay(groups, date), keep: [groupId], recent: recentGroups });
  const groupName = groups.find((g) => g.id === groupId)?.name;

  const draft: ExpenseDraft = { amountPaise, date, categoryId, note: normalizeNote(label), tags, cardId, groupId };
  const [start] = useState(() => JSON.stringify({ ...draft }));
  const dirty = JSON.stringify(draft) !== start && !pending;
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  const validPresets = useMemo(() => {
    if (editing || !presets) return [];
    const ids = new Set(variableCats.map((c) => c.id));
    return presets.filter((p) => p.amountPaise > 0 && p.label.length > 0 && ids.has(p.categoryId));
  }, [editing, presets, variableCats]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c] as const)), [categories]);

  // The chosen category always shows in the short row, even if it isn't a
  // recent one (an old expense being edited).
  const top = rankedCats.slice(0, TOP_CATEGORIES);
  const chosen = rankedCats.find((c) => c.id === categoryId);
  const shortRow =
    chosen && !top.some((c) => c.id === chosen.id) ? [chosen, ...top.slice(0, TOP_CATEGORIES - 1)] : top;

  const allowDecimal = fractionDigitsFor(currency) > 0;
  const symbol = currencySymbol(currency, locale);
  const intFormat = useMemo(() => new Intl.NumberFormat(locale), [locale]);

  const dateFmt = useMemo(
    () => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }),
    [locale],
  );

  function submit() {
    if (amountPaise <= 0 || !categoryId || pending) return;
    if (!editing && cards.length > 0) {
      writeLocal(CARD_BY_CATEGORY_KEY, JSON.stringify({ ...cardMemory, [categoryId]: cardId ?? NO_CARD }));
    }
    onSubmit(draft);
  }

  function onEnter(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (isDesktop) submit();
      else (e.target as HTMLElement).blur();
    }
  }

  if (variableCats.length === 0) {
    return <StarterCategoriesEmpty hasAnyCategory={categories.length > 0} {...(onNavigateAway ? { onNavigate: onNavigateAway } : {})} />;
  }

  const sameDay = (a: Date, b: Date) => a.getTime() === b.getTime();
  const dateKind = pickingDate ? "other" : sameDay(date, today) ? "today" : sameDay(date, yesterday) ? "yesterday" : "other";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-x-hidden overflow-y-auto overscroll-contain [&>*]:shrink-0">
        {isDesktop ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="expense-amount">Amount</Label>
            <MoneyInput
              id="expense-amount"
              valueMinor={amountPaise}
              onChangeMinor={(n) => setEntry(paiseToEntry(n))}
              currency={currency}
              locale={locale}
              autoFocus={!editing}
              onKeyDown={onEnter}
            />
          </div>
        ) : (
          <div className="flex items-baseline justify-center gap-2 text-(--text)">
            <span className="font-display text-3xl text-(--muted)" aria-hidden>
              {symbol}
            </span>
            <span
              role="status"
              aria-live="polite"
              aria-atomic="true"
              aria-label={`Amount: ${amountPaise > 0 ? formatCurrency(amountPaise, currency, locale) : "No amount entered"}`}
              className="font-display text-5xl pb-num tracking-tight"
            >
              {formatEntry(entry, intFormat.format)}
            </span>
            {allowDecimal ? (
              <button
                type="button"
                onClick={() => setEntry((s) => pressEntryKey(s, "."))}
                aria-label="Decimal point"
                className="ml-1 flex h-11 w-11 items-center justify-center self-center rounded-full bg-(--surface-2)/60 font-display text-xl text-(--muted) transition-colors active:scale-[0.97] active:bg-(--surface-2)"
              >
                .
              </button>
            ) : null}
          </div>
        )}

        {!showAll ? (
          <div
            role="radiogroup"
            aria-label="Category"
            className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]"
          >
            {shortRow.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={categoryId === c.id}
                onClick={() => setPicked(c.id)}
                className={pill(categoryId === c.id)}
              >
                <CategoryIcon name={c.icon} color={c.color} size="sm" />
                {c.name}
              </button>
            ))}
            {variableCats.length > shortRow.length ? (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border border-dashed border-(--control-border) px-3 text-sm text-(--muted) transition-colors active:scale-[0.97]"
              >
                All categories
              </button>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-(--muted)">Category</span>
              <button
                type="button"
                onClick={() => setShowAll(false)}
                className="min-h-11 px-1 text-sm text-(--muted) underline-offset-2 hover:underline"
              >
                Show fewer
              </button>
            </div>
            <div role="radiogroup" aria-label="Category" className="grid max-h-[180px] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
              {rankedCats.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={categoryId === c.id}
                  onClick={() => {
                    setPicked(c.id);
                    setShowAll(false);
                  }}
                  className={cn(
                    "flex min-h-11 items-center gap-1.5 rounded-input border px-2 text-sm font-medium transition-colors active:scale-[0.97]",
                    categoryId === c.id
                      ? "border-(--accent) bg-(--accent)/30 text-(--text)"
                      : "border-(--border) bg-(--surface-2)/40 text-(--muted)",
                  )}
                >
                  <CategoryIcon name={c.icon} color={c.color} size="sm" />
                  <span className="truncate">{c.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Usually right already: one button each, showing what's picked. */}
        <div className="flex gap-1.5">
          <DetailMenu
            name="Day"
            className="shrink-0"
            value={dateKind}
            text={sameDay(date, today) ? "Today" : sameDay(date, yesterday) ? "Yesterday" : dateFmt.format(date)}
            options={[
              { value: "today", label: "Today" },
              { value: "yesterday", label: "Yesterday" },
              { value: "other", label: "Other date" },
            ]}
            onChange={(kind) => {
              setPickingDate(kind === "other");
              if (kind !== "other") setDate(kind === "today" ? today : yesterday);
            }}
          />
          {cards.length > 0 || cardId ? (
            <DetailMenu
              name="Paid with"
              value={cardId ?? NO_CARD}
              text={cardId ? (cards.find((c) => c.id === cardId)?.name ?? "Removed card") : "UPI or cash"}
              options={[
                { value: NO_CARD, label: "UPI or cash" },
                ...cards.map((c) => ({ value: c.id, label: c.name })),
                // An old expense on a card that's since been removed.
                ...(cardId && !cards.some((c) => c.id === cardId) ? [{ value: cardId, label: "Removed card" }] : []),
              ]}
              onChange={(v) => setPickedCard(v === NO_CARD ? null : v)}
              hint={best ? `${best.card.name} gives you the longest to pay for this: ${best.days} days.` : null}
            />
          ) : null}
          {groupChoices.length > 0 ? (
            <DetailMenu
              name="Group"
              value={groupId ?? NO_GROUP}
              text={groupName ?? "No group"}
              empty={groupId === null}
              options={[
                { value: NO_GROUP, label: "No group" },
                ...groupChoices.map((g) => ({ value: g.id, label: g.name })),
              ]}
              onChange={(v) => setPickedGroup(v === NO_GROUP ? null : v)}
            />
          ) : null}
        </div>
        {dateKind === "other" ? (
          <DatePicker id="expense-date" value={date} onChange={(d) => setDate(d ?? today)} max={today} />
        ) : null}

        <div className="flex gap-2">
          <Input
            id="expense-label"
            type="text"
            autoComplete="off"
            maxLength={280}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={onEnter}
            placeholder="Label, like Lunch or Petrol"
            aria-label="Label (optional)"
            className="min-w-0 flex-1 sm:h-11"
          />
          {showTags ? null : (
            <button
              type="button"
              onClick={() => setShowTags(true)}
              aria-label="Add tags"
              title="Add tags"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-input border border-(--border) text-(--muted) transition-colors hover:text-(--text) active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--ring)"
            >
              <Tag className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        {showTags ? <TagInput id="expense-tags" autoFocus={!initial?.tags.length} value={tags} onChange={setTags} suggestions={tagSuggestions} /> : null}

        {/* Last, so nothing above moves when typing an amount hides them. */}
        {validPresets.length > 0 && onPreset && amountPaise === 0 ? (
          <div
            role="group"
            aria-label="Presets"
            className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]"
          >
            {validPresets.map((p) => {
              const cat = categoryById.get(p.categoryId);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onPreset(p)}
                  className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-(--border) bg-(--surface-2)/60 px-3 text-sm font-medium text-(--text) transition-transform active:scale-[0.97]"
                >
                  {cat ? <CategoryIcon name={cat.icon} color={cat.color} size="sm" /> : null}
                  <span>{p.label}</span>
                  <span className="pb-num text-(--muted)">{formatCurrency(p.amountPaise, currency, locale)}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        <FormError message={error} />
      </div>

      <div className="flex shrink-0 flex-col gap-2">
        {isDesktop ? null : (
          <div className="grid grid-cols-3 gap-2" aria-label="Numpad">
            {ROW_KEYS.map((k) =>
              k === "back" ? (
                <button
                  key="back"
                  type="button"
                  onClick={() => setEntry((s) => pressEntryKey(s, "back"))}
                  aria-label="Delete last digit"
                  className="flex h-11 items-center justify-center rounded-input bg-(--surface-2)/60 text-(--muted) transition-colors active:scale-[0.97] active:bg-(--surface-2)"
                >
                  <Delete className="h-5 w-5" aria-hidden />
                </button>
              ) : (
                <button
                  key={k}
                  type="button"
                  onClick={() => setEntry((s) => pressEntryKey(s, k))}
                  className={cn(
                    "h-11 rounded-input bg-(--surface-2)/60 font-display text-(--text) pb-num transition-colors active:scale-[0.97] active:bg-(--surface-2)",
                    k === "00" ? "text-xl" : "text-2xl",
                  )}
                >
                  {k}
                </button>
              ),
            )}
          </div>
        )}

        <Button
          type="button"
          onClick={submit}
          disabled={pending || amountPaise <= 0 || !categoryId}
          className="h-12 w-full text-base"
        >
          {pending ? (
            "Saving…"
          ) : amountPaise <= 0 ? (
            "Enter an amount"
          ) : !categoryId ? (
            "Pick a category"
          ) : (
            <>
              <Check className="h-4 w-4" aria-hidden />
              {submitLabel}
            </>
          )}
        </Button>
        {isDesktop ? (
          <p className="text-xs text-(--muted)">
            Press{" "}
            <kbd className="rounded-xs border border-(--border) bg-(--surface-2) px-1 font-mono text-caption">Enter</kbd>{" "}
            to {editing ? "save" : "log"}.
          </p>
        ) : null}
      </div>
    </div>
  );
}

