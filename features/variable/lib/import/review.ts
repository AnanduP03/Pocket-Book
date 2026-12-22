/**
 * Builds the review list shown before anything is saved. Pure.
 *
 * Sections, in display order:
 *   new     — ready to add, ticked;
 *   check   — amount or date couldn't be read with confidence, unticked;
 *   logged  — already in Pocketbook (or imported before), unticked;
 *   skipped — money received, failed or pending payments: never added here.
 */

import { assignImportIds, matchExisting, type ExistingExpense, type MatchResult } from "./dedupe";
import { buildCategoryIndex, predictCategory } from "@/features/variable/lib/predict-category";
import type { Direction, RowStatus } from "./parse";

export type ReadingLike = {
  image: number;
  date: string | null;
  payee: string | null;
  direction: Direction;
  status: RowStatus;
  amountPaise: number | null;
  amountCheck: "ok" | "unclear";
  preview: string;
};

export type Section = "new" | "check" | "logged" | "skipped";
export type SkipReason = "money-in" | "failed" | "pending";

export type ReviewRow = ReadingLike & {
  id: string;
  section: Section;
  skipReason: SkipReason | null;
  match: MatchResult;
  categoryId: string | null;
  selected: boolean;
};

export type ReviewContext = {
  existing: (ExistingExpense & { categoryId: string })[];
  history: { note: string; categoryId: string }[];
};

export type Review = {
  rows: ReviewRow[];
  /** Rows dropped because an earlier screenshot already had them. */
  repeats: number;
};

export function buildReview(
  readings: readonly ReadingLike[],
  ctx: ReviewContext,
  variableCategoryIds: Set<string>,
): Review {
  const ids = assignImportIds(readings);
  const kept = readings
    .map((r, i) => ({ r, id: ids[i]!.id, repeat: ids[i]!.sameAs !== null }))
    .filter((x) => !x.repeat);
  const matches = matchExisting(
    kept.map(({ r, id }) => ({ id, date: r.date, amountPaise: r.amountPaise, payee: r.payee })),
    ctx.existing,
  );
  const index = buildCategoryIndex(ctx.history);

  const rows = kept.map(({ r, id }, i): ReviewRow => {
    const match = matches[i]!;
    const skipReason: SkipReason | null =
      r.status === "failed"
        ? "failed"
        : r.status === "pending"
          ? "pending"
          : r.direction === "credit"
            ? "money-in"
            : null;
    const unclear = r.amountCheck !== "ok" || r.amountPaise === null || r.date === null;
    const section: Section = skipReason
      ? "skipped"
      : match.kind !== "new"
        ? "logged"
        : unclear
          ? "check"
          : "new";
    return {
      ...r,
      id,
      section,
      skipReason,
      match,
      categoryId: predictCategory(r.payee, index, variableCategoryIds),
      selected: section === "new",
    };
  });

  const order: Record<Section, number> = { new: 0, check: 1, logged: 2, skipped: 3 };
  rows.sort(
    (a, b) =>
      order[a.section] - order[b.section] ||
      (b.date ?? "").localeCompare(a.date ?? ""),
  );
  return { rows, repeats: readings.length - kept.length };
}

/** The date range to fetch existing expenses for. */
export function dateSpan(readings: readonly { date: string | null }[]): {
  start: string;
  end: string;
} | null {
  const dates = readings.map((r) => r.date).filter((d): d is string => d !== null).sort();
  return dates.length ? { start: dates[0]!, end: dates[dates.length - 1]! } : null;
}

/** Why the selected rows can't be saved yet, or null when they can. */
export function blockingIssue(rows: readonly ReviewRow[]): string | null {
  const chosen = rows.filter((r) => r.selected);
  if (chosen.length === 0) return "Tick at least one payment to add.";
  const noCategory = chosen.filter((r) => !r.categoryId).length;
  if (noCategory > 0) {
    return noCategory === 1
      ? "Pick a category for 1 payment."
      : `Pick a category for ${noCategory} payments.`;
  }
  const incomplete = chosen.filter((r) => r.amountPaise === null || r.date === null).length;
  if (incomplete > 0) {
    return incomplete === 1
      ? "1 ticked payment is missing its amount or date."
      : `${incomplete} ticked payments are missing an amount or date.`;
  }
  return null;
}
