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

describe("card statement reminders", () => {
  const st = (daysToDue: number) => ({
    cardId: "c1",
    name: "HDFC",
    closesOn: "2026-12-15T00:00:00.000Z",
    amountPaise: 915000,
    daysToDue,
  });

  it("says when a statement is out, then when it's due soon, then overdue, each with its own id", () => {
    const out = buildNotifications(base({ cardStatements: [st(11)] }))[0]!;
    const soon = buildNotifications(base({ cardStatements: [st(2)] }))[0]!;
    const late = buildNotifications(base({ cardStatements: [st(-1)] }))[0]!;
    expect([out.title, soon.title, late.title]).toEqual([
      "HDFC bill is out",
      "HDFC bill is due in 2 days",
      "HDFC bill is overdue",
    ]);
    expect(new Set([out.id, soon.id, late.id]).size).toBe(3);
    expect(late.detail).toBe("₹9150 was due yesterday. Mark it paid once you have.");
  });

  it("asks for the amount of a bill that has none, but never calls it overdue", () => {
    const none = (daysToDue: number) => ({ ...st(daysToDue), amountPaise: null });
    expect(buildNotifications(base({ cardStatements: [none(11)] }))[0]!.detail).toBe(
      "Due in 11 days. Enter the amount to keep track of it.",
    );
    expect(buildNotifications(base({ cardStatements: [none(2)] }))[0]!.title).toBe("HDFC bill is due in 2 days");
    expect(buildNotifications(base({ cardStatements: [none(-1)] }))).toHaveLength(0);
  });

  it("stays quiet when bill reminders are off", () => {
    const n = buildNotifications(
      base({ prefs: { ...DEFAULT_NOTIFICATION_PREFS, billDaysBefore: 0 }, cardStatements: [st(2)] }),
    );
    expect(n).toHaveLength(0);
  });

  it("warns in the week before a token expires and just after", () => {
    const t = (daysLeft: number) =>
      buildNotifications(base({ tokens: [{ id: "t", name: "iPhone Shortcut", daysLeft }] })).map((n) => n.title);
    expect(t(8)).toEqual([]);
    expect(t(5)).toEqual(["iPhone Shortcut stops working in 5 days"]);
    expect(t(0)).toEqual(["iPhone Shortcut stops working today"]);
    expect(t(-1)).toEqual(["iPhone Shortcut has stopped working"]);
    expect(t(-8)).toEqual([]);
  });
});
