import { describe, expect, it } from "vitest";
import { localClock, planPush } from "./push-plan";
import type { AppNotification } from "./build";

const n = (id: string, title = id): AppNotification => ({ id, tone: "info", title, detail: `${title} detail`, href: `/x/${id}` });
// 02:30 UTC = 08:00 in Kolkata, 21:30 previous day in New York.
const at0230 = new Date("2026-12-22T02:30:00.000Z");
const base = { items: [n("a")], sentIds: [], lastSentDay: null, now: at0230, timeZone: "Asia/Kolkata" };

describe("localClock", () => {
  it("uses the user's zone for day and hour", () => {
    expect(localClock(at0230, "Asia/Kolkata")).toEqual({ day: "2026-12-22", hour: 8 });
    expect(localClock(at0230, "America/New_York")).toEqual({ day: "2026-12-21", hour: 21 });
    expect(localClock(new Date("2026-12-22T00:10:00Z"), "UTC").hour).toBe(0);
  });
});

describe("planPush", () => {
  it("sends one push for a single new item, linking to it", () => {
    expect(planPush(base)).toMatchObject({ send: true, title: "a", body: "a detail", url: "/x/a", day: "2026-12-22", sentIds: ["a"] });
  });

  it("summarises several new items and links Home", () => {
    const p = planPush({ ...base, items: [n("a"), n("b"), n("c"), n("d")] });
    expect(p).toMatchObject({ send: true, title: "4 things need a look", body: "a · b · c", url: "/dashboard" });
  });

  it("never repeats an item, and stays quiet when nothing is new", () => {
    const p = planPush({ ...base, items: [n("a"), n("b")], sentIds: ["a"] });
    expect(p).toMatchObject({ send: true, title: "b", sentIds: ["a", "b"] });
    expect(planPush({ ...base, sentIds: ["a"] })).toEqual({ send: false, reason: "nothing-new" });
  });

  it("at most once per local day", () => {
    expect(planPush({ ...base, lastSentDay: "2026-12-22" })).toEqual({ send: false, reason: "already-today" });
    expect(planPush({ ...base, lastSentDay: "2026-12-21" }).send).toBe(true);
  });

  it("respects quiet hours in the user's zone", () => {
    expect(planPush({ ...base, timeZone: "Europe/London" })).toEqual({ send: false, reason: "quiet-hours" }); // 02:30
    expect(planPush({ ...base, timeZone: "America/Los_Angeles" }).send).toBe(true); // 18:30
  });
});
