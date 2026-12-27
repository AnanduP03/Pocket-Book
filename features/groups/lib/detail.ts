/**
 * What a group's page shows, from its entries. Pure: `today` is the user's
 * day (UTC midnight), like every date here.
 */
export type Entry = {
  id: string;
  date: Date;
  amountPaise: number;
  categoryId: string;
  cardId: string | null;
};

export type GroupDates = { startDate: Date | null; endDate: Date | null };

export type Slice = { key: string; totalPaise: number };
export type Bar = { start: Date; totalPaise: number };

export type GroupDetail = {
  totalPaise: number;
  count: number;
  byCategory: Slice[];
  /** Key is a card id, or "none" for UPI, cash or bank. */
  byCard: Slice[];
  /** Only for groups with a first and last day. */
  trip: {
    beforePaise: number;
    duringPaise: number;
    afterPaise: number;
    days: number;
    /** Days gone by so far; 0 before it starts. */
    elapsedDays: number;
    /** Spent on those days, per day; null before it starts. */
    perDayPaise: number | null;
  } | null;
  /** Without dates: this calendar year's total. */
  thisYearPaise: number;
  bars: { unit: "day" | "month"; items: Bar[] };
};

const DAY = 86_400_000;
/** Longer than this, a bar per day is unreadable: use months. */
const MAX_DAY_BARS = 45;
const MAX_MONTH_BARS = 12;

const dayOf = (d: Date) => {
  const x = new Date(d);
  return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate());
};
const monthOf = (t: number) => {
  const x = new Date(t);
  return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1);
};
const addMonths = (t: number, n: number) => {
  const x = new Date(t);
  return Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + n, 1);
};

function slices(entries: readonly Entry[], key: (e: Entry) => string): Slice[] {
  const sums = new Map<string, number>();
  for (const e of entries) sums.set(key(e), (sums.get(key(e)) ?? 0) + e.amountPaise);
  return [...sums].map(([k, totalPaise]) => ({ key: k, totalPaise })).sort((a, b) => b.totalPaise - a.totalPaise);
}

export function buildGroupDetail(entries: readonly Entry[], dates: GroupDates, today: Date): GroupDetail {
  const now = dayOf(today);
  const totalPaise = entries.reduce((s, e) => s + e.amountPaise, 0);
  const year = new Date(now).getUTCFullYear();
  const thisYearPaise = entries.reduce(
    (s, e) => (new Date(e.date).getUTCFullYear() === year ? s + e.amountPaise : s),
    0,
  );

  let trip: GroupDetail["trip"] = null;
  if (dates.startDate && dates.endDate) {
    const start = dayOf(dates.startDate);
    const end = dayOf(dates.endDate);
    let beforePaise = 0;
    let duringPaise = 0;
    let afterPaise = 0;
    for (const e of entries) {
      const t = dayOf(e.date);
      if (t < start) beforePaise += e.amountPaise;
      else if (t > end) afterPaise += e.amountPaise;
      else duringPaise += e.amountPaise;
    }
    const days = (end - start) / DAY + 1;
    const elapsedDays = now < start ? 0 : Math.min(days, (now - start) / DAY + 1);
    trip = {
      beforePaise,
      duringPaise,
      afterPaise,
      days,
      elapsedDays,
      perDayPaise: elapsedDays > 0 ? Math.round(duringPaise / elapsedDays) : null,
    };
  }

  const byDay = trip !== null && trip.days <= MAX_DAY_BARS;
  const items: Bar[] = [];
  if (byDay && dates.startDate) {
    const start = dayOf(dates.startDate);
    for (let i = 0; i < trip!.days; i++) items.push({ start: new Date(start + i * DAY), totalPaise: 0 });
  } else if (entries.length > 0) {
    const months = entries.map((e) => monthOf(dayOf(e.date)));
    const last = Math.max(...months);
    let m = Math.max(Math.min(...months), addMonths(last, -(MAX_MONTH_BARS - 1)));
    for (; m <= last; m = addMonths(m, 1)) items.push({ start: new Date(m), totalPaise: 0 });
  }
  const at = new Map(items.map((b) => [b.start.getTime(), b]));
  for (const e of entries) {
    const t = dayOf(e.date);
    const bar = at.get(byDay ? t : monthOf(t));
    if (bar) bar.totalPaise += e.amountPaise;
  }

  return {
    totalPaise,
    count: entries.length,
    byCategory: slices(entries, (e) => e.categoryId),
    byCard: slices(entries, (e) => e.cardId ?? "none"),
    trip,
    thisYearPaise,
    bars: { unit: byDay ? "day" : "month", items },
  };
}

export type GroupPhase = "running" | "upcoming" | "open" | "past" | "finished";

export function groupPhase(g: GroupDates & { finished: boolean }, today: Date): GroupPhase {
  if (g.finished) return "finished";
  const now = dayOf(today);
  if (g.startDate && now < dayOf(g.startDate)) return "upcoming";
  if (g.endDate && now > dayOf(g.endDate)) return "past";
  return g.startDate && g.endDate ? "running" : "open";
}
