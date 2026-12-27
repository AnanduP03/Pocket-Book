/**
 * Rule-based insights over the user's own figures. Every insight states
 * the numbers it came from (`why`), uses only recorded data, and makes no
 * recommendation beyond what the app itself can do (e.g. "add it as a
 * bill"). Projections are labelled as "if the pace holds" arithmetic.
 *
 * Pure: inputs are plain numbers and rows, so each rule is unit-tested.
 */

export type InsightMonth = {
  label: string;
  incomePaise: number;
  fixedPaise: number;
  variablePaise: number;
  /** Variable spend per categoryId. */
  variableByCategory: Record<string, number>;
};

export type InsightSpend = {
  id: string;
  date: Date;
  amountPaise: number;
  categoryId: string;
  note: string | null;
};

export type InsightInput = {
  /** Oldest first; the last entry is the current, partial month. */
  months: InsightMonth[];
  daysElapsed: number;
  daysInMonth: number;
  /** Variable spends over the same months. */
  spends: InsightSpend[];
  categoryName: (id: string) => string | undefined;
  /** Names of active bills, so a bill isn't re-suggested as a subscription. */
  billNames: string[];
  format: (paise: number) => string;
  /** Budgets in force (features/budgets). A budgeted category gets a
   *  budget insight instead of the vs-usual one. */
  budgets?: InsightBudget[] | undefined;
};

export type InsightBudget = {
  categoryId: string;
  period: "month" | "year";
  state: "under" | "watch" | "over";
  plannedPaise: number;
  spentPaise: number;
  remainingPaise: number;
  elapsedRatio: number;
};

export type InsightTone = "warning" | "good" | "neutral";

export type Insight = {
  id: string;
  kind:
    | "pace"
    | "category"
    | "savings-rate"
    | "income"
    | "subscription"
    | "unusual"
    | "budget";
  tone: InsightTone;
  title: string;
  /** Why it was generated: the figures behind it. */
  why: string;
  href?: string;
  /** For ordering: the money at stake. */
  weightPaise: number;
};

export type InsightsResult =
  | { status: "ok"; insights: Insight[] }
  | { status: "not-enough-data"; monthsWithData: number; needed: number };

/** Full months with any spending, needed before comparisons mean much. */
export const MIN_FULL_MONTHS = 2;

/**
 * The one "this category is above usual" rule, shared by the Insights list
 * and Home's "Where it went" card so they never disagree: already 30% past
 * a usual *full* month, and by at least ₹1,000 (so small categories don't
 * cry wolf over ₹200).
 */
export function isCategoryAboveUsual(paise: number, usualPaise: number): boolean {
  return usualPaise > 0 && paise >= usualPaise * 1.3 && paise - usualPaise >= 1_000_00;
}
const MAX_INSIGHTS = 6;
/** Below this many days the month-to-date is too noisy to extrapolate. */
const MIN_DAYS_FOR_PACE = 7;

const pct = (r: number) => `${Math.round(r * 100)}%`;
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** "Swiggy order #4411" → "swiggy order". Used to match repeat charges. */
export function normalizeNote(note: string): string {
  return note
    .toLowerCase()
    .replace(/[#\d]+/g, " ")
    .replace(/[^\p{L}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function generateInsights(input: InsightInput): InsightsResult {
  const { months } = input;
  const current = months[months.length - 1];
  const full = months.slice(0, -1);
  const active = full.filter((m) => m.variablePaise + m.fixedPaise > 0);
  if (!current || active.length < MIN_FULL_MONTHS) {
    return {
      status: "not-enough-data",
      monthsWithData: active.length,
      needed: MIN_FULL_MONTHS,
    };
  }

  const out: Insight[] = [
    ...paceInsight(input, current, active),
    ...budgetInsights(input),
    ...categoryInsights(input, current, active).filter(
      (i) => !input.budgets?.some((b) => i.id === `category:${b.categoryId}`),
    ),
    ...savingsRateInsight(input, full),
    ...incomeInsight(input, full, current),
    ...subscriptionInsights(input),
    ...unusualSpendInsights(input),
  ];

  const toneRank: Record<InsightTone, number> = { warning: 0, neutral: 1, good: 2 };
  out.sort(
    (a, b) => toneRank[a.tone] - toneRank[b.tone] || b.weightPaise - a.weightPaise,
  );
  return { status: "ok", insights: out.slice(0, MAX_INSIGHTS) };
}

function paceInsight(
  { daysElapsed, daysInMonth, format }: InsightInput,
  current: InsightMonth,
  active: InsightMonth[],
): Insight[] {
  if (daysElapsed < MIN_DAYS_FOR_PACE || current.variablePaise <= 0) return [];
  const usual = mean(active.map((m) => m.variablePaise));
  if (usual <= 0) return [];
  const projected = Math.round((current.variablePaise / daysElapsed) * daysInMonth);
  const ratio = projected / usual - 1;
  if (Math.abs(ratio) < 0.15) return [];
  const up = ratio > 0;
  return [
    {
      id: "pace",
      kind: "pace",
      tone: up ? "warning" : "good",
      title: up
        ? `Everyday spending is running ${pct(ratio)} above your usual month`
        : `Everyday spending is running ${pct(-ratio)} below your usual month`,
      why: `${format(current.variablePaise)} in ${daysElapsed} days. If that pace holds, the month ends near ${format(projected)}, against a ${active.length}-month average of ${format(Math.round(usual))}.`,
      href: "/variable",
      weightPaise: Math.abs(projected - usual),
    },
  ];
}

function categoryInsights(
  { categoryName, format, daysElapsed, daysInMonth }: InsightInput,
  current: InsightMonth,
  active: InsightMonth[],
): Insight[] {
  const out: Insight[] = [];
  const daysLeft = daysInMonth - daysElapsed;
  for (const [id, paise] of Object.entries(current.variableByCategory)) {
    const usual = mean(active.map((m) => m.variableByCategory[id] ?? 0));
    // Already past the usual *full* month, mid-month: no projection needed.
    if (!isCategoryAboveUsual(paise, usual)) continue;
    const name = categoryName(id) ?? "A category";
    out.push({
      id: `category:${id}`,
      kind: "category",
      tone: "warning",
      title: `${name} is already ${pct(paise / usual - 1)} over a usual month`,
      why: `${format(paise)} so far this month${daysLeft > 0 ? `, with ${daysLeft} days to go` : ""}. Your ${active.length}-month average for ${name} is ${format(Math.round(usual))}.`,
      weightPaise: paise - usual,
    });
  }
  return out.sort((a, b) => b.weightPaise - a.weightPaise).slice(0, 2);
}

function savingsRateInsight(
  { format }: InsightInput,
  full: InsightMonth[],
): Insight[] {
  const withIncome = full.filter((m) => m.incomePaise > 0);
  if (withIncome.length < 3) return [];
  const rate = (m: InsightMonth) =>
    (m.incomePaise - m.fixedPaise - m.variablePaise) / m.incomePaise;
  const last = withIncome[withIncome.length - 1]!;
  const earlier = withIncome.slice(0, -1);
  const before = mean(earlier.map(rate));
  const now = rate(last);
  const change = now - before;
  if (Math.abs(change) < 0.05) return [];
  const up = change > 0;
  return [
    {
      id: "savings-rate",
      kind: "savings-rate",
      tone: up ? "good" : "warning",
      title: `You kept ${pct(now)} of income in ${last.label}, ${up ? "up" : "down"} from ${pct(before)}`,
      why: `${last.label}: ${format(last.incomePaise)} income, ${format(last.fixedPaise + last.variablePaise)} out. The ${earlier.length} months before averaged ${pct(before)} kept.`,
      weightPaise: Math.abs(Math.round(change * last.incomePaise)),
    },
  ];
}

function incomeInsight(
  { format }: InsightInput,
  full: InsightMonth[],
  current: InsightMonth,
): Insight[] {
  const series = [...full, current].filter((m) => m.incomePaise > 0);
  if (series.length < 2) return [];
  const prev = series[series.length - 2]!;
  const last = series[series.length - 1]!;
  if (prev.incomePaise === last.incomePaise) return [];
  const up = last.incomePaise > prev.incomePaise;
  return [
    {
      id: "income",
      kind: "income",
      tone: "neutral",
      title: `Income ${up ? "rose" : "fell"} to ${format(last.incomePaise)} in ${last.label}`,
      why: `From ${format(prev.incomePaise)} in ${prev.label}, based on your income entries.`,
      href: "/income",
      weightPaise: Math.abs(last.incomePaise - prev.incomePaise),
    },
  ];
}

function subscriptionInsights({
  spends,
  months,
  billNames,
  format,
}: InsightInput): Insight[] {
  const bills = billNames.map(normalizeNote).filter(Boolean);
  const groups = new Map<string, InsightSpend[]>();
  for (const s of spends) {
    if (!s.note) continue;
    const key = normalizeNote(s.note);
    if (key.length < 3) continue;
    const g = groups.get(key);
    if (g) g.push(s);
    else groups.set(key, [s]);
  }
  const out: Insight[] = [];
  for (const [key, rows] of groups) {
    if (bills.some((b) => b.includes(key) || key.includes(b))) continue;
    const monthKeys = new Set(
      rows.map((r) => `${r.date.getUTCFullYear()}-${r.date.getUTCMonth()}`),
    );
    // About once a month, three months or more, at a steady price.
    if (monthKeys.size < 3 || rows.length > monthKeys.size + 1) continue;
    const amounts = rows.map((r) => r.amountPaise);
    const mid = median(amounts);
    if (amounts.some((a) => Math.abs(a - mid) > mid * 0.15)) continue;
    const label = rows[rows.length - 1]!.note!.trim();
    out.push({
      id: `subscription:${key}`,
      kind: "subscription",
      tone: "neutral",
      title: `“${label}” looks like a regular monthly charge`,
      why: `Logged in ${monthKeys.size} of the last ${months.length} months at about ${format(Math.round(mid))}. As a bill it would count in Promised and show when it's due.`,
      href: "/fixed",
      weightPaise: Math.round(mid),
    });
  }
  return out.sort((a, b) => b.weightPaise - a.weightPaise).slice(0, 2);
}

function unusualSpendInsights({
  spends,
  categoryName,
  format,
}: InsightInput): Insight[] {
  if (spends.length === 0) return [];
  const history = new Map<string, number[]>();
  for (const s of spends) {
    const xs = history.get(s.categoryId);
    if (xs) xs.push(s.amountPaise);
    else history.set(s.categoryId, [s.amountPaise]);
  }
  const latest = spends.reduce((d, s) => (s.date > d ? s.date : d), spends[0]!.date);
  const currentMonth = `${latest.getUTCFullYear()}-${latest.getUTCMonth()}`;
  return unusualSpends({
    recent: spends.filter(
      (s) => `${s.date.getUTCFullYear()}-${s.date.getUTCMonth()}` === currentMonth,
    ),
    history,
    categoryName,
    format,
  });
}

/** Smaller spends than this are never called unusual. */
export const UNUSUAL_MIN_PAISE = 1_000_00;

/**
 * The "large for this category" rule, shared by the Insights list and the
 * bell: three times a typical spend, once a category has six to go by.
 */
export function unusualSpends({
  recent,
  history,
  categoryName,
  format,
}: Pick<InsightInput, "categoryName" | "format"> & {
  /** The latest month's spends. */
  recent: InsightSpend[];
  /** Every amount per category over six months, `recent` included. */
  history: ReadonlyMap<string, number[]>;
}): Insight[] {
  const out: Insight[] = [];
  for (const s of recent) {
    const amounts = history.get(s.categoryId) ?? [];
    if (amounts.length < 6) continue;
    const typical = median(amounts);
    if (s.amountPaise < typical * 3 || s.amountPaise < UNUSUAL_MIN_PAISE) continue;
    const name = categoryName(s.categoryId) ?? "this category";
    out.push({
      id: `unusual:${s.id}`,
      kind: "unusual",
      tone: "neutral",
      title: `${format(s.amountPaise)}${s.note ? ` on “${s.note.trim()}”` : ""} is large for ${name}`,
      why: `A typical ${name} spend is ${format(Math.round(typical))} (median of ${amounts.length}). Worth a look if it wasn't planned.`,
      href: "/variable",
      weightPaise: s.amountPaise - typical,
    });
  }
  return out.sort((a, b) => b.weightPaise - a.weightPaise).slice(0, 2);
}

/** Only budgets that need attention: calm ones stay on the Budgets page. */
function budgetInsights({ budgets = [], categoryName, format }: InsightInput): Insight[] {
  const out: Insight[] = [];
  for (const b of budgets) {
    if (b.state === "under") continue;
    const name = categoryName(b.categoryId) ?? "A category";
    const span = b.period === "year" ? "this year's" : "this month's";
    const used = b.plannedPaise > 0 ? b.spentPaise / b.plannedPaise : 1;
    out.push(
      b.state === "over"
        ? {
            id: `budget-${b.categoryId}`,
            kind: "budget",
            tone: "warning",
            title: `${name} is ${format(-b.remainingPaise)} over ${span} budget`,
            why: `${format(b.spentPaise)} spent of ${format(b.plannedPaise)} planned.`,
            href: "/budgets",
            weightPaise: -b.remainingPaise,
          }
        : {
            id: `budget-${b.categoryId}`,
            kind: "budget",
            tone: "warning",
            title: `${name} has ${format(b.remainingPaise)} left of ${span} budget`,
            why: `${pct(used)} used with ${pct(b.elapsedRatio)} of the ${b.period} gone.`,
            href: "/budgets",
            weightPaise: b.spentPaise - b.plannedPaise * b.elapsedRatio,
          },
    );
  }
  return out;
}
