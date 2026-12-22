"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CategoryIcon } from "@/features/categories/components/CategoryIcon";
import type { PlainCategory } from "@/db/repositories/categories";
import { formatCurrency, minorToInputString, parseAmountToMinor } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import type { ReviewRow } from "../../lib/import/review";

type Props = {
  row: ReviewRow;
  categories: PlainCategory[];
  currency: string;
  locale: string;
  matched: { note: string | null; date: string } | null;
  onChange: (id: string, patch: Partial<ReviewRow>) => void;
  disabled?: boolean;
};

const SKIP_TEXT = {
  "money-in": "Money received",
  failed: "Payment failed",
  pending: "Payment pending",
} as const;

function shortDate(iso: string | null, locale: string) {
  if (!iso) return "No date";
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function ImportRow({ row, categories, currency, locale, matched, onChange, disabled = false }: Props) {
  const [open, setOpen] = useState(row.section === "check");
  const [amountText, setAmountText] = useState(
    row.amountPaise ? minorToInputString(row.amountPaise, currency) : "",
  );
  const skipped = row.section === "skipped";
  const imported = row.match.kind === "imported";
  const selectable = !skipped && !imported;
  const checkboxId = `import-${row.id}`;

  return (
    <li className={cn("flex flex-col gap-2 px-4 py-3", skipped && "opacity-75")}>
      <div className="flex items-start gap-3">
        {selectable ? (
          <input
            id={checkboxId}
            type="checkbox"
            checked={row.selected}
            disabled={disabled}
            onChange={(e) => onChange(row.id, { selected: e.target.checked })}
            className="mt-1 h-5 w-5 shrink-0 accent-(--accent)"
          />
        ) : (
          <span className="h-5 w-5 shrink-0" aria-hidden />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor={selectable ? checkboxId : undefined} className="truncate text-sm font-medium text-(--text)">
              {row.payee ?? "Unknown payee"}
            </label>
            <span className={cn("shrink-0 text-sm font-semibold tabular-nums", row.amountPaise === null ? "text-(--muted)" : "text-(--text)")}>
              {row.amountPaise === null ? "Amount?" : formatCurrency(row.amountPaise, currency, locale)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 text-xs text-(--muted)">
            <span>{shortDate(row.date, locale)}</span>
            {skipped && row.skipReason ? <span>{SKIP_TEXT[row.skipReason]}</span> : null}
            {imported ? <span>Imported before</span> : null}
          </div>
          {matched && row.match.kind === "duplicate" ? (
            <p className="text-xs text-(--muted)">
              Matches “{matched.note ?? "an expense without a note"}” on {shortDate(matched.date, locale)}
            </p>
          ) : null}
        </div>
      </div>

      {selectable ? (
        <div className="flex items-center gap-2 pl-8">
          <Select
            value={row.categoryId ?? ""}
            onValueChange={(v) => onChange(row.id, { categoryId: v })}
            disabled={disabled}
          >
            <SelectTrigger aria-label={`Category for ${row.payee ?? "this payment"}`} className="h-9 flex-1">
              <SelectValue placeholder="Pick a category" />
            </SelectTrigger>
            <SelectContent>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  <span className="flex items-center gap-2">
                    <CategoryIcon name={c.icon} color={c.color} size="sm" />
                    {c.name}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-input px-2 text-xs font-medium text-(--muted) hover:bg-(--surface-2) hover:text-(--text)"
          >
            {open ? "Hide" : "Edit"}
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} aria-hidden />
          </button>
        </div>
      ) : null}

      {open && selectable ? (
        <div className="flex flex-col gap-3 pl-8">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local data URL of the user's own screenshot */}
          <img
            src={row.preview}
            alt="This row in your screenshot"
            className="w-full rounded-input border border-(--border)"
          />
          <label className="flex flex-col gap-1 text-xs text-(--muted)">
            Paid to
            <Input
              value={row.payee ?? ""}
              maxLength={280}
              onChange={(e) => onChange(row.id, { payee: e.target.value || null })}
              disabled={disabled}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-(--muted)">
              Amount
              <Input
                inputMode="decimal"
                value={amountText}
                onChange={(e) => {
                  setAmountText(e.target.value);
                  onChange(row.id, {
                    amountPaise: parseAmountToMinor(e.target.value, currency),
                    amountCheck: "ok",
                  });
                }}
                disabled={disabled}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-(--muted)">
              Date
              <Input
                type="date"
                value={row.date ?? ""}
                onChange={(e) => onChange(row.id, { date: e.target.value || null })}
                disabled={disabled}
              />
            </label>
          </div>
        </div>
      ) : null}
    </li>
  );
}
