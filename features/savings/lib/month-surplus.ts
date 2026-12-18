/**
 * Pure month-close math shared by the dashboard queries (to *offer* a
 * sweep / cover) and the savings actions (to *perform* one). The server
 * always recomputes these figures itself: client-supplied amounts and
 * dates are never trusted.
 *
 * Month ranges are half-open: [monthStart, nextMonthStart).
 */
import { z } from "zod";

export type PendingSweep = {
  monthLabel: string;
  /** ISO, UTC midnight of the 1st. */
  monthStart: string;
  /** ISO, UTC midnight of the month's last day. */
  monthEnd: string;
  surplusPaise: number;
};

export type ShortfallHint = {
  shortfallPaise: number;
  balancePaise: number;
  coverablePaise: number;
};

export type SweepAllocation = {
  goalId: string;
  /** Display only; ignored by the server (it uses the stored goal name). */
  goalName?: string;
  amountPaise: number;
};

const MONTH_LABELS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const DAY_MS = 86_400_000;

export type MonthWindow = {
  /** UTC midnight, 1st of the month (inclusive). */
  start: Date;
  /** UTC midnight, 1st of the following month (exclusive). */
  nextStart: Date;
  /** UTC midnight of the last day (for display / effectiveDate). */
  lastDay: Date;
  daysInMonth: number;
  /** "YYYY-MM" */
  periodKey: string;
  label: string;
};

export function periodKeyOf(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Calendar-month window containing `ref` (offset by `monthOffset`). */
export function monthWindowUtc(ref: Date, monthOffset = 0): MonthWindow {
  const start = new Date(
    Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() + monthOffset, 1),
  );
  const nextStart = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1),
  );
  const lastDay = new Date(nextStart.getTime() - DAY_MS);
  return {
    start,
    nextStart,
    lastDay,
    daysInMonth: lastDay.getUTCDate(),
    periodKey: periodKeyOf(start),
    label: `${MONTH_LABELS_LONG[start.getUTCMonth()]} ${start.getUTCFullYear()}`,
  };
}

/** Inclusive upper bound for repos that still take `$lte end`. */
export function inclusiveEnd(nextStart: Date): Date {
  return new Date(nextStart.getTime() - 1);
}

export type IncomeStep = {
  amountPaise: number;
  effectiveDate: Date;
  createdAt?: Date;
};

/**
 * Income is a step function: the latest entry effective before `cutoff`
 * (exclusive) applies. Ties on effectiveDate resolve to the newest row.
 */
export function incomeAsOf(entries: IncomeStep[], cutoff: Date): number {
  let best: IncomeStep | null = null;
  const c = cutoff.getTime();
  for (const e of entries) {
    const t = new Date(e.effectiveDate).getTime();
    if (t >= c) continue;
    if (!best) {
      best = e;
      continue;
    }
    const bt = new Date(best.effectiveDate).getTime();
    if (
      t > bt ||
      (t === bt &&
        (e.createdAt ? new Date(e.createdAt).getTime() : 0) >
          (best.createdAt ? new Date(best.createdAt).getTime() : 0))
    ) {
      best = e;
    }
  }
  return best?.amountPaise ?? 0;
}

export type MonthFigures = {
  incomePaise: number;
  fixedPaise: number;
  variablePaise: number;
};

export function monthSurplus(f: MonthFigures): number {
  return f.incomePaise - f.fixedPaise - f.variablePaise;
}

/** A sweep offer for a closed month, or null when there's nothing to move. */
export function buildPendingSweep(
  window: MonthWindow,
  figures: MonthFigures,
  alreadySwept: boolean,
): PendingSweep | null {
  if (alreadySwept) return null;
  const surplus = monthSurplus(figures);
  if (!Number.isInteger(surplus) || surplus <= 0) return null;
  return {
    monthLabel: window.label,
    monthStart: window.start.toISOString(),
    monthEnd: window.lastDay.toISOString(),
    surplusPaise: surplus,
  };
}

/** Days elapsed in the month as of `today` (UTC-midnight encoded), 1..n. */
export function daysElapsedIn(window: MonthWindow, today: Date): number {
  const d = Math.floor((today.getTime() - window.start.getTime()) / DAY_MS) + 1;
  return Math.max(1, Math.min(d, window.daysInMonth));
}

/** End-of-month free cash if variable spend keeps its current daily pace. */
export function projectedFreeCash(
  figures: MonthFigures,
  daysElapsed: number,
  daysInMonth: number,
): number {
  const elapsed = Math.max(1, Math.min(daysElapsed, daysInMonth));
  const dailyBurn = figures.variablePaise / elapsed;
  const projectedExtra = Math.round(dailyBurn * (daysInMonth - elapsed));
  return monthSurplus(figures) - projectedExtra;
}

export function buildShortfallHint(
  projectedFreeCashPaise: number,
  balancePaise: number,
  alreadyCovered: boolean,
): ShortfallHint | null {
  if (alreadyCovered) return null;
  if (projectedFreeCashPaise >= 0) return null;
  if (balancePaise <= 0) return null;
  const shortfall = -projectedFreeCashPaise;
  return {
    shortfallPaise: shortfall,
    balancePaise,
    coverablePaise: Math.min(shortfall, balancePaise),
  };
}

/** Goal ids are app-generated (UUIDs, or legacy `g…` ids): short, URL-safe. */
const GOAL_ID_RE = /^[A-Za-z0-9_-]{1,40}$/;

const allocationSchema = z.object({
  goalId: z.string().regex(GOAL_ID_RE, "Invalid goal"),
  goalName: z.string().max(80).optional(),
  amountPaise: z
    .number()
    .int("Each allocation must be a whole number of paise")
    .positive("Each allocation must be positive")
    .max(Number.MAX_SAFE_INTEGER),
});

export const sweepAllocationsSchema = z
  .array(allocationSchema)
  .max(50, "Too many allocations");

export type ValidatedAllocation = { goalId: string; amountPaise: number };

export type AllocationCheck =
  | { ok: true; allocations: ValidatedAllocation[] }
  | { ok: false; message: string };

/**
 * Validate untrusted sweep allocations against the server-computed surplus
 * and the user's stored goal ids. An empty / missing list means "one
 * unallocated entry for the whole surplus".
 */
export function validateSweepAllocations(
  raw: unknown,
  surplusPaise: number,
  knownGoalIds: ReadonlySet<string>,
): AllocationCheck {
  if (raw === undefined || raw === null) return { ok: true, allocations: [] };
  const parsed = sweepAllocationsSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Invalid allocations",
    };
  }
  const seen = new Set<string>();
  let total = 0;
  const out: ValidatedAllocation[] = [];
  for (const a of parsed.data) {
    if (!knownGoalIds.has(a.goalId)) {
      return { ok: false, message: "Unknown savings goal." };
    }
    if (seen.has(a.goalId)) {
      return { ok: false, message: "Each goal can appear only once." };
    }
    seen.add(a.goalId);
    total += a.amountPaise;
    out.push({ goalId: a.goalId, amountPaise: a.amountPaise });
  }
  if (out.length > 0 && total !== surplusPaise) {
    return {
      ok: false,
      message: "Allocations must add up to the month's surplus.",
    };
  }
  return { ok: true, allocations: out };
}
