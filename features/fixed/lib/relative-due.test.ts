import { describe, it, expect } from "vitest";
import { relativeDue } from "./relative-due";

const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));

describe("relativeDue", () => {
  const now = utc(2026, 7, 15);

  it("labels today and tomorrow", () => {
    expect(relativeDue(utc(2026, 7, 15), now)).toEqual({
      label: "Due today",
      tone: "due",
    });
    expect(relativeDue(utc(2026, 7, 16), now)).toEqual({
      label: "Tomorrow",
      tone: "upcoming",
    });
  });

  it("labels near-future days relatively", () => {
    expect(relativeDue(utc(2026, 7, 18), now)).toEqual({
      label: "In 3 days",
      tone: "upcoming",
    });
  });

  it("uses an absolute date beyond a week", () => {
    const r = relativeDue(utc(2026, 7, 30), now, "en-US");
    expect(r.tone).toBe("upcoming");
    expect(r.label).toMatch(/^Due /);
  });

  it("labels overdue bills, pluralizing days", () => {
    expect(relativeDue(utc(2026, 7, 14), now)).toEqual({
      label: "1 day overdue",
      tone: "overdue",
    });
    expect(relativeDue(utc(2026, 7, 13), now)).toEqual({
      label: "2 days overdue",
      tone: "overdue",
    });
  });
});
