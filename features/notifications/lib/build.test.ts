import { describe, expect, it } from "vitest";
import { buildNotifications, DEFAULT_NOTIFICATION_PREFS, type NotificationInput } from "./build";

const base = (over: Partial<NotificationInput> = {}): NotificationInput => ({
  prefs: DEFAULT_NOTIFICATION_PREFS,
  dueNow: [],
  upcoming: [],
  budgets: [],
  unusual: [],
  monthKey: "2026-12",
  format: (p) => `₹${p / 100}`,
  ...over,
});
const up = (id: string, daysAway: number, autoDebit = false) => ({
  id, name: id.toUpperCase(), amountPaise: 1000, dueDate: `2026-12-${String(22 + daysAway).padStart(2, "0")}T00:00:00.000Z`, daysAway, autoDebit,
});

describe("buildNotifications", () => {
  it("reminds about bills inside the lead time only", () => {
    const n = buildNotifications(base({ upcoming: [up("a", 1), up("b", 3), up("c", 4)] }));
    expect(n.map((x) => x.title)).toEqual(["A is due tomorrow", "B is due in 3 days"]);
    expect(n[0]!.id).toBe("bill-a@2026-12-23");
  });

  it("says when an auto-debit will settle itself", () => {
    expect(buildNotifications(base({ upcoming: [up("rent", 2, true)] }))[0]!.detail).toContain("auto-debit");
  });

  it("summarises due bills in one warning, first", () => {
    const n = buildNotifications(
      base({
        upcoming: [up("a", 1)],
        dueNow: [
          { id: "x", name: "Rent", amountPaise: 1500000, dueDate: "2026-12-01T00:00:00.000Z" },
          { id: "y", name: "Gym", amountPaise: 150000, dueDate: "2026-12-05T00:00:00.000Z" },
        ],
      }),
    );
    expect(n[0]).toMatchObject({ tone: "warning", title: "2 bills due now", detail: "₹16500 to pay. Mark them paid once you have." });
    expect(n).toHaveLength(2);
  });

  it("budget warnings only for watch/over, and the id changes as the state worsens", () => {
    const b = (state: "under" | "watch" | "over", remainingPaise: number) =>
      buildNotifications(base({ budgets: [{ categoryId: "food", name: "Food", state, remainingPaise, period: "month" }] }));
    expect(b("under", 500)).toEqual([]);
    expect(b("watch", 500)[0]).toMatchObject({ id: "budget-food-2026-12-watch", detail: "₹5 left this month." });
    expect(b("over", -500)[0]).toMatchObject({ id: "budget-food-2026-12-over", title: "Food is over budget", detail: "₹5 over this month." });
  });

  it("respects each preference", () => {
    const all = base({
      upcoming: [up("a", 1)],
      dueNow: [{ id: "x", name: "Rent", amountPaise: 1, dueDate: "2026-12-01" }],
      budgets: [{ categoryId: "food", name: "Food", state: "over", remainingPaise: -1, period: "month" }],
      unusual: [{ id: "unusual:s1", title: "Big spend", why: "…" }],
    });
    expect(buildNotifications({ ...all, prefs: { billDaysBefore: 0, budgets: false, unusual: false } })).toEqual([]);
    expect(buildNotifications({ ...all, prefs: { billDaysBefore: 0, budgets: false, unusual: true } }).map((n) => n.id)).toEqual(["unusual:s1"]);
  });

  it("never repeats an id and caps the list", () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ id: `unusual:${i % 10}`, title: "t", why: "w" }));
    const n = buildNotifications(base({ unusual: many }));
    expect(new Set(n.map((x) => x.id)).size).toBe(n.length);
    expect(n.length).toBeLessThanOrEqual(8);
  });
});
