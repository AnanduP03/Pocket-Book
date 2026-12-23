import { describe, expect, it } from "vitest";
import { entryToPaise, formatEntry, paiseToEntry, pressEntryKey } from "./amount-entry";

const press = (keys: Parameters<typeof pressEntryKey>[1][]) =>
  keys.reduce((s, k) => pressEntryKey(s, k), "");

describe("pressEntryKey", () => {
  it("builds whole rupees and avoids leading zeros", () => {
    expect(press([0, 0, 5, 0])).toBe("50");
    expect(press([1, 2, 0])).toBe("120");
  });

  it("supports the 00 key", () => {
    expect(press([5, "00"])).toBe("500");
    expect(press(["00"])).toBe("0");
  });

  it("handles a decimal point, capped at two places", () => {
    expect(press([4, 9, ".", 5])).toBe("49.5");
    expect(press([4, 9, ".", 5, 0, 7])).toBe("49.50");
    expect(press([".", 5])).toBe("0.5");
  });

  it("ignores a second decimal point", () => {
    expect(press([1, ".", 2, "."])).toBe("1.2");
  });

  it("caps integer digits", () => {
    expect(press([1, 2, 3, 4, 5, 6, 7, 8, 9])).toBe("12345678");
  });

  it("backspaces through the decimal point", () => {
    expect(pressEntryKey("1.5", "back")).toBe("1.");
    expect(pressEntryKey("1.", "back")).toBe("1");
    expect(pressEntryKey("", "back")).toBe("");
  });
});

describe("entryToPaise", () => {
  it("converts without float error", () => {
    expect(entryToPaise("")).toBe(0);
    expect(entryToPaise("120")).toBe(12000);
    expect(entryToPaise("0.29")).toBe(29);
    expect(entryToPaise("49.5")).toBe(4950);
    expect(entryToPaise("12.")).toBe(1200);
  });
});

describe("formatEntry", () => {
  const fmt = (n: number) => n.toLocaleString("en-IN");
  it("groups the integer part and keeps the typed fraction", () => {
    expect(formatEntry("", fmt)).toBe("0");
    expect(formatEntry("123456", fmt)).toBe("1,23,456");
    expect(formatEntry("12.", fmt)).toBe("12.");
    expect(formatEntry("12.5", fmt)).toBe("12.5");
  });
});

describe("paiseToEntry", () => {
  it("round-trips with entryToPaise", () => {
    for (const p of [0, 100, 12000, 12050, 12005, 99, 123456789]) {
      expect(entryToPaise(paiseToEntry(p))).toBe(p);
    }
  });

  it("writes whole rupees without a decimal and trims a trailing zero", () => {
    expect(paiseToEntry(12000)).toBe("120");
    expect(paiseToEntry(12050)).toBe("120.5");
    expect(paiseToEntry(12005)).toBe("120.05");
    expect(paiseToEntry(0)).toBe("");
  });
});
