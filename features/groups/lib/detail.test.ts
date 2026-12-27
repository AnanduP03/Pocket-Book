import { describe, expect, it } from "vitest";
import { buildGroupDetail, groupPhase, type Entry } from "./detail";
import { groupForDay, groupsForExpense, inUseFirst, pickableGroups, type GroupOption } from "./options";

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const entry = (id: string, date: string, amountPaise: number, categoryId = "food", cardId: string | null = null): Entry => ({
  id, date: d(date), amountPaise, categoryId, cardId,
});
const dates = { startDate: d("2027-02-10"), endDate: d("2027-02-15") };

describe("buildGroupDetail", () => {
  const entries = [
    entry("a", "2027-01-20", 12_000_00, "travel", "axis"),
    entry("b", "2027-02-10", 1_000_00),
    entry("c", "2027-02-15", 2_000_00),
    entry("d", "2027-02-16", 500_00, "travel"),
  ];

  it("splits a trip into before, during (both ends included) and after", () => {
    const r = buildGroupDetail(entries, dates, d("2027-03-01"));
    expect(r.totalPaise).toBe(15_500_00);
    expect(r.trip).toEqual({
      beforePaise: 12_000_00, duringPaise: 3_000_00, afterPaise: 500_00,
      days: 6, elapsedDays: 6, perDayPaise: 500_00,
    });
  });

  it("averages over the days gone by, and has no average before it starts", () => {
    expect(buildGroupDetail(entries.slice(0, 2), dates, d("2027-02-11")).trip).toMatchObject({ elapsedDays: 2, perDayPaise: 500_00 });
    expect(buildGroupDetail(entries.slice(0, 1), dates, d("2027-01-25")).trip).toMatchObject({ elapsedDays: 0, perDayPaise: null });
  });

  it("draws every trip day, leaving out bookings made before", () => {
    const { bars } = buildGroupDetail(entries, dates, d("2027-03-01"));
    expect(bars.unit).toBe("day");
    expect(bars.items.map((b) => b.totalPaise)).toEqual([1_000_00, 0, 0, 0, 0, 2_000_00]);
  });

  it("shows months for a group without dates, filling the gaps", () => {
    const r = buildGroupDetail(
      [entry("a", "2026-11-05", 100), entry("b", "2027-01-09", 200), entry("c", "2027-01-20", 50)],
      { startDate: null, endDate: null },
      d("2027-01-25"),
    );
    expect(r.trip).toBeNull();
    expect(r.thisYearPaise).toBe(250);
    expect(r.bars).toEqual({
      unit: "month",
      items: [
        { start: d("2026-11-01"), totalPaise: 100 },
        { start: d("2026-12-01"), totalPaise: 0 },
        { start: d("2027-01-01"), totalPaise: 250 },
      ],
    });
  });

  it("keeps at most the last twelve months of bars but the whole total", () => {
    const r = buildGroupDetail(
      [entry("a", "2025-01-05", 100), entry("b", "2027-01-09", 200)],
      { startDate: null, endDate: null },
      d("2027-01-25"),
    );
    expect(r.bars.items).toHaveLength(12);
    expect(r.totalPaise).toBe(300);
  });

  it("ranks categories and how it was paid", () => {
    const r = buildGroupDetail(entries, dates, d("2027-03-01"));
    expect(r.byCategory).toEqual([{ key: "travel", totalPaise: 12_500_00 }, { key: "food", totalPaise: 3_000_00 }]);
    expect(r.byCard).toEqual([{ key: "axis", totalPaise: 12_000_00 }, { key: "none", totalPaise: 3_500_00 }]);
  });

  it("copes with an empty group", () => {
    const r = buildGroupDetail([], { startDate: null, endDate: null }, d("2027-01-25"));
    expect(r).toMatchObject({ totalPaise: 0, count: 0, bars: { items: [] } });
  });
});

describe("groupPhase", () => {
  it("follows the dates", () => {
    const g = { ...dates, finished: false };
    expect(groupPhase(g, d("2027-02-09"))).toBe("upcoming");
    expect(groupPhase(g, d("2027-02-10"))).toBe("running");
    expect(groupPhase(g, d("2027-02-15"))).toBe("running");
    expect(groupPhase(g, d("2027-02-16"))).toBe("past");
    expect(groupPhase({ ...g, finished: true }, d("2027-02-12"))).toBe("finished");
    expect(groupPhase({ startDate: null, endDate: null, finished: false }, d("2027-02-12"))).toBe("open");
  });
});

describe("groupForDay", () => {
  const g = (id: string, start: string | null, end: string | null, finished = false): GroupOption => ({
    id, name: id, startDate: start ? d(start) : null, endDate: end ? d(end) : null, finished,
  });
  it("picks the group whose dates cover the day, the latest to start first", () => {
    const all = [g("long", "2027-02-01", "2027-02-28"), g("trip", "2027-02-10", "2027-02-15"), g("bike", null, null)];
    expect(groupForDay(all, d("2027-02-12"))).toBe("trip");
    expect(groupForDay(all, d("2027-02-20"))).toBe("long");
    expect(groupForDay(all, d("2027-03-20"))).toBeNull();
  });
  it("never assumes finished or open-ended groups", () => {
    expect(groupForDay([g("x", "2027-02-01", "2027-02-28", true), g("y", "2027-02-01", null)], d("2027-02-12"))).toBeNull();
  });
  it("offers groups in use, plus a finished one already chosen", () => {
    const all = [g("a", null, null), g("b", null, null, true)];
    expect(pickableGroups(all, null).map((x) => x.id)).toEqual(["a"]);
    expect(pickableGroups(all, "b").map((x) => x.id)).toEqual(["a", "b"]);
  });
});

describe("groupsForExpense", () => {
  const g = (id: string, start: string | null, end: string | null, finished = false): GroupOption => ({
    id, name: id, startDate: start ? d(start) : null, endDate: end ? d(end) : null, finished,
  });
  const all = [
    g("wedding", null, null), g("goa", "2027-04-01", "2027-04-05"), g("trip", "2027-02-10", "2027-02-15"),
    g("old", "2026-08-01", "2026-08-05"), g("done", null, null, true), g("bike", null, null),
  ];
  const ids = (o: Parameters<typeof groupsForExpense>[1]) => groupsForExpense(all, o).map((x) => x.id);

  it("leads with the running trip, then groups used lately, then the rest", () => {
    expect(ids({ day: d("2027-02-12"), first: "trip", recent: ["bike", "trip"] })).toEqual(["trip", "bike", "wedding", "goa"]);
  });
  it("offers a trip that's over only for days within it, on its page, or once chosen", () => {
    expect(ids({ day: d("2027-02-16"), first: null })).not.toContain("trip");
    expect(ids({ day: d("2027-02-15"), first: null })).toContain("trip");
    expect(ids({ day: d("2027-02-16"), first: "trip" })[0]).toBe("trip");
    expect(ids({ day: d("2027-02-16"), first: null, keep: ["done"] })).toContain("done");
  });
  it("ignores remembered groups that are gone or finished", () => {
    expect(ids({ day: d("2027-02-16"), first: null, recent: ["deleted", "done", "bike"] })).toEqual(["bike", "wedding", "goa"]);
  });
});

describe("inUseFirst", () => {
  it("shows the running trip, then the group spent on last, empty ones after", () => {
    const row = (id: string, phase: string, lastUsed: string | null) => ({ id, phase, lastUsed: lastUsed ? d(lastUsed) : null });
    const rows = [
      row("goa", "upcoming", null), row("flat", "open", "2027-01-02"), row("bike", "open", "2027-02-01"),
      row("trip", "running", null), row("old", "past", "2027-02-02"), row("done", "finished", "2027-02-03"),
    ];
    expect(inUseFirst(rows).map((r) => r.id)).toEqual(["trip", "bike", "flat", "goa"]);
  });
});
