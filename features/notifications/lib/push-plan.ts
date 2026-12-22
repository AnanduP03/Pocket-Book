import type { AppNotification } from "./build";

/**
 * Decides whether a user gets a push right now, and what it says. Pure.
 *
 * Rules: at most one push per local day, only between 07:00 and 21:59 in
 * the user's time zone, and only for notifications not pushed before. So
 * the cron can run daily (Vercel Hobby) or hourly without spamming.
 */

export const PUSH_START_HOUR = 7;
export const PUSH_END_HOUR = 22; // exclusive

export function localClock(now: Date, timeZone: string): { day: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) };
}

export type PushPlan =
  | { send: false; reason: "quiet-hours" | "already-today" | "nothing-new" }
  | {
      send: true;
      title: string;
      body: string;
      url: string;
      day: string;
      /** The ids to remember as pushed (current + earlier, capped). */
      sentIds: string[];
    };

export function planPush(input: {
  items: AppNotification[];
  sentIds: string[];
  lastSentDay: string | null;
  now: Date;
  timeZone: string;
}): PushPlan {
  const { day, hour } = localClock(input.now, input.timeZone);
  if (hour < PUSH_START_HOUR || hour >= PUSH_END_HOUR) return { send: false, reason: "quiet-hours" };
  if (input.lastSentDay === day) return { send: false, reason: "already-today" };
  const seen = new Set(input.sentIds);
  const fresh = input.items.filter((n) => !seen.has(n.id));
  if (fresh.length === 0) return { send: false, reason: "nothing-new" };

  const first = fresh[0]!;
  const title = fresh.length === 1 ? first.title : `${fresh.length} things need a look`;
  const body =
    fresh.length === 1
      ? first.detail
      : fresh
          .slice(0, 3)
          .map((n) => n.title)
          .join(" · ");
  return {
    send: true,
    title,
    body,
    url: fresh.length === 1 ? first.href : "/dashboard",
    day,
    sentIds: [...input.sentIds, ...fresh.map((n) => n.id)].slice(-100),
  };
}
