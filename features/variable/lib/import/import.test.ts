import { describe, expect, it } from "vitest";
import {
  analyzeAmount,
  digitsToPaise,
  inkMask,
  segmentGlyphs,
  type Gray,
} from "./glyphs";
import {
  cleanPayee,
  findAmountAnchors,
  findYearHeaders,
  groupRows,
  interpretRow,
  parseDate,
  type OcrWord,
} from "./parse";
import { assignImportIds, fnv1a64, matchExisting, nameSimilarity } from "./dedupe";

/** Draw filled boxes (glyph stand-ins) on a white or black canvas. */
function canvas(
  width: number,
  height: number,
  boxes: [number, number, number, number][],
  dark = false,
): Gray {
  const data = new Uint8Array(width * height).fill(dark ? 20 : 250);
  for (const [x0, y0, x1, y1] of boxes) {
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) data[y * width + x] = dark ? 235 : 15;
  }
  return { data, width, height };
}

describe("glyph segmentation", () => {
  it("splits glyphs at empty columns and trims rows", () => {
    const img = canvas(40, 20, [
      [2, 3, 6, 16],
      [10, 3, 14, 16],
      [18, 14, 19, 17],
    ]);
    expect(segmentGlyphs(img)).toEqual([
      { x0: 2, x1: 6, y0: 3, y1: 16 },
      { x0: 10, x1: 14, y0: 3, y1: 16 },
      { x0: 18, x1: 19, y0: 14, y1: 17 },
    ]);
  });

  it("reads light text on a dark background (dark mode)", () => {
    const img = canvas(20, 10, [[3, 2, 6, 8]], true);
    const mask = inkMask(img);
    expect(mask[5 * 20 + 4]).toBe(1);
    expect(mask[0]).toBe(0);
  });
});

describe("amount layout", () => {
  // ₹ 1 , 5 0 0 with a + in front: + is mid-height, comma is low.
  const plusAmount = [
    { x0: 0, x1: 8, y0: 8, y1: 16 }, // +
    { x0: 11, x1: 19, y0: 2, y1: 21 }, // ₹
    { x0: 22, x1: 26, y0: 2, y1: 21 }, // 1
    { x0: 29, x1: 31, y0: 19, y1: 24 }, // ,
    { x0: 33, x1: 41, y0: 2, y1: 21 }, // 5
    { x0: 44, x1: 52, y0: 2, y1: 21 }, // 0
    { x0: 55, x1: 63, y0: 2, y1: 21 }, // 0
  ];

  it("finds the sign, the ₹ and counts the digits after it", () => {
    const a = analyzeAmount(plusAmount)!;
    expect(a.sign).toBe("+");
    expect(a.currency.x0).toBe(11);
    expect(a.digitCount).toBe(4);
    expect(a.digitsX0).toBe(22);
    expect(a.fused).toBe(false);
  });

  it("doesn't take a tall + for the ₹", () => {
    // GPay's + is ~70% of digit height but floats above the baseline.
    const a = analyzeAmount([
      { x0: 0, x1: 8, y0: 6, y1: 19 }, // + (70% tall, offset down)
      ...plusAmount.slice(1),
    ])!;
    expect(a.sign).toBe("+");
    expect(a.currency.x0).toBe(11);
    expect(a.digitCount).toBe(4);
  });

  it("keeps a spaced ₹ and drops text far to the left", () => {
    const a = analyzeAmount([
      { x0: 0, x1: 30, y0: 2, y1: 21 }, // end of the payee name, far left
      { x0: 70, x1: 78, y0: 11, y1: 13 }, // −
      { x0: 84, x1: 92, y0: 2, y1: 21 }, // ₹
      { x0: 102, x1: 110, y0: 2, y1: 21 }, // 3 (after a space)
      { x0: 113, x1: 121, y0: 2, y1: 21 }, // 4
      { x0: 124, x1: 132, y0: 2, y1: 21 }, // 0
    ])!;
    expect(a.sign).toBe("-");
    expect(a.currency.x0).toBe(84);
    expect(a.digitCount).toBe(3);
  });

  it("recognises a minus sign", () => {
    const a = analyzeAmount([
      { x0: 0, x1: 8, y0: 11, y1: 13 },
      ...plusAmount.slice(1),
    ])!;
    expect(a.sign).toBe("-");
  });

  it("flags a ₹ fused to the first digit", () => {
    const a = analyzeAmount([
      { x0: 0, x1: 20, y0: 2, y1: 21 }, // ₹ and 4 touching
      { x0: 23, x1: 31, y0: 2, y1: 21 },
    ])!;
    expect(a.fused).toBe(true);
  });
});

describe("digitsToPaise", () => {
  it.each([
    ["249", 24_900],
    ["1,500", 150_000],
    ["1,286.50", 128_650],
    ["1.286.50", 128_650], // comma read as a dot
    ["12,499", 1_249_900],
    ["1,00,000", 10_000_000],
    ["249.00", 24_900],
  ])("%s → %i paise", (text, paise) => {
    expect(digitsToPaise(text)).toBe(paise);
  });

  it("rejects empty and absurd readings", () => {
    expect(digitsToPaise("")).toBeNull();
    expect(digitsToPaise(",.")).toBeNull();
    expect(digitsToPaise("0")).toBeNull();
    expect(digitsToPaise("12345678901")).toBeNull();
  });
});

const ctx = { today: new Date(Date.UTC(2025, 11, 22)) };

describe("parseDate", () => {
  it.each([
    ["21 Dec", "2025-12-21"],
    ["21 Dec 2024", "2024-12-21"],
    ["5th January 2025, 08:15 PM", "2025-01-05"],
    ["Dec 3, 2025", "2025-12-03"],
    ["21/12/2025", "2025-12-21"],
    ["01-02-25", "2025-02-01"],
    ["Today", "2025-12-22"],
    ["Yesterday, 9:12 PM", "2025-12-21"],
    ["28 Dec", "2024-12-28"], // later than today this year → last year
    ["12 Sept", "2025-09-12"],
    ["21Dec, 7:02 PM", "2025-12-21"], // OCR dropped the space
  ])("%s → %s", (text, want) => {
    expect(parseDate(text, ctx)).toBe(want);
  });

  it("uses a section header's year", () => {
    expect(parseDate("28 Dec", { ...ctx, yearHint: 2023 })).toBe("2023-12-28");
  });

  it("ignores text without a date and impossible dates", () => {
    expect(parseDate("Swiggy", ctx)).toBeNull();
    expect(parseDate("31 Feb 2025", ctx)).toBeNull();
  });
});

describe("cleanPayee", () => {
  it.each([
    ["Paid to Ramesh Kumar", "Ramesh Kumar"],
    ["Received from ZEPTO", "ZEPTO"],
    ["‘ Swiggy |", "Swiggy"],
    ["Airtel Prepaid Successful", "Airtel Prepaid"],
  ])("%s → %s", (line, want) => {
    expect(cleanPayee(line)).toBe(want);
  });

  it("drops lines that aren't names", () => {
    expect(cleanPayee("’ :")).toBeNull();
    expect(cleanPayee("12")).toBeNull();
  });
});

/** Words as Tesseract returned them for the GPay-style mock (1080px wide). */
const W = (text: string, x0: number, y0: number, x1: number, y1: number): OcrWord => ({
  text, x0, y0, x1, y1,
});
const mockWords: OcrWord[] = [
  W("Transaction", 42, 55, 300, 96),
  W("history", 310, 55, 528, 96),
  W("December", 45, 152, 230, 185),
  W("2025", 240, 152, 303, 185),
  W("Swiggy", 180, 247, 316, 280),
  W("21", 179, 290, 205, 315),
  W("Dec", 212, 290, 260, 315),
  W("3249", 949, 267, 1038, 297),
  W("Ramesh", 182, 416, 330, 450),
  W("Kumar", 340, 416, 468, 450),
  W("20", 179, 458, 205, 483),
  W("Dec", 212, 458, 260, 483),
  W("+31,500", 889, 435, 1038, 471),
  W("Chai", 180, 1087, 270, 1120),
  W("Point", 280, 1087, 372, 1120),
  W("17", 181, 1128, 205, 1153),
  W("Dec", 212, 1128, 260, 1153),
  W("45", 972, 1107, 1038, 1137),
];

describe("finding rows", () => {
  it("anchors on right-aligned amounts and groups payee and date", () => {
    const anchors = findAmountAnchors(mockWords, 1080);
    expect(anchors.map((a) => a.text)).toEqual(["3249", "+31,500", "45"]);
    const rows = groupRows(mockWords, anchors);
    expect(rows.map((r) => r.lines)).toEqual([
      ["Swiggy", "21 Dec"],
      ["Ramesh Kumar", "20 Dec"],
      ["Chai Point", "17 Dec"],
    ]);
  });

  it("keeps a header above the first row out of it", () => {
    const rows = groupRows(mockWords, findAmountAnchors(mockWords, 1080));
    expect(rows[0]!.lines).not.toContain("December 2025");
  });

  it("reads year headers", () => {
    expect(findYearHeaders(mockWords)).toEqual([{ y: 152, year: 2025 }]);
  });

  it("skips times and years on the right", () => {
    const anchors = findAmountAnchors(
      [W("08:15", 900, 10, 1000, 40), W("2025", 900, 100, 1000, 130)],
      1080,
    );
    expect(anchors).toEqual([]);
  });

  it("joins a detached ₹ onto its digits", () => {
    const anchors = findAmountAnchors(
      [W("Paid", 100, 100, 160, 130), W("%", 880, 100, 900, 130), W("249.00", 910, 100, 1030, 130)],
      1080,
    );
    expect(anchors).toHaveLength(1);
    expect(anchors[0]!.text).toBe("%249.00");
    expect(anchors[0]!.box.x0).toBe(880);
  });
});

describe("interpretRow", () => {
  it("reads a payment", () => {
    expect(interpretRow(["Swiggy", "21 Dec"], null, ctx)).toEqual({
      date: "2025-12-21",
      payee: "Swiggy",
      direction: "debit",
      status: "ok",
    });
  });

  it("treats + and 'Received' as money in", () => {
    expect(interpretRow(["Ramesh", "20 Dec"], "+", ctx).direction).toBe("credit");
    expect(interpretRow(["Received from Ramesh", "20 Dec"], null, ctx).direction).toBe("credit");
  });

  it("marks failed and pending payments", () => {
    expect(interpretRow(["Paid to Airtel", "18 Dec", "Failed"], null, ctx).status).toBe("failed");
    expect(interpretRow(["Paid to Airtel", "Pending"], null, ctx).status).toBe("pending");
  });
});

describe("import ids and duplicates", () => {
  const base = { date: "2025-12-17", amountPaise: 4_500, payee: "Chai Point" };

  it("is stable across runs", () => {
    expect(fnv1a64("abc")).toBe(fnv1a64("abc"));
    expect(fnv1a64("abc")).toHaveLength(16);
    const a = assignImportIds([{ image: 0, ...base }]);
    const b = assignImportIds([{ image: 0, ...base }]);
    expect(a[0]!.id).toBe(b[0]!.id);
    expect(a[0]!.id).toMatch(/^imp:[0-9a-f]{16}$/);
  });

  it("keeps two identical payments in one screenshot apart", () => {
    const r = assignImportIds([
      { image: 0, ...base },
      { image: 0, ...base },
    ]);
    expect(r[0]!.id).not.toBe(r[1]!.id);
    expect(r.map((x) => x.sameAs)).toEqual([null, null]);
  });

  it("merges a row repeated in an overlapping screenshot", () => {
    const r = assignImportIds([
      { image: 0, ...base },
      { image: 1, ...base },
      { image: 1, ...base, payee: "Chai Point Cafe" },
    ]);
    expect(r[1]!.sameAs).toBe(0);
    // Row 0 already explains one chai in screenshot 1; this is a second one.
    expect(r[2]!.sameAs).toBeNull();
  });

  it("matches a slightly misread name across screenshots", () => {
    const r = assignImportIds([
      { image: 0, ...base },
      { image: 1, ...base, payee: "Chai Point Cafe" },
    ]);
    expect(r[1]!.sameAs).toBe(0);
  });

  it("scores name similarity", () => {
    expect(nameSimilarity("Zepto Marketplace Pvt Ltd", "ZEPTO MARKETPLACE")).toBeCloseTo(0.5);
    expect(nameSimilarity("Swiggy", "Zomato")).toBe(0);
    expect(nameSimilarity(null, "Swiggy")).toBe(0);
  });

  it("matches existing expenses, best match first, each used once", () => {
    const rows = [
      { id: "imp:a", date: "2025-12-17", amountPaise: 4_500, payee: "Chai Point" },
      { id: "imp:b", date: "2025-12-17", amountPaise: 4_500, payee: "Chai Point" },
      { id: "imp:c", date: "2025-12-18", amountPaise: 29_900, payee: "Airtel" },
      { id: "imp:d", date: "2025-12-19", amountPaise: 10_000, payee: "Shop" },
      { id: "imp:e", date: null, amountPaise: 10_000, payee: "Shop" },
    ];
    const existing = [
      { id: "x1", date: "2025-12-17", amountPaise: 4_500, note: "chai", clientId: null },
      { id: "x2", date: "2025-12-19", amountPaise: 29_900, note: "Airtel recharge", clientId: null },
      { id: "x3", date: "2025-12-21", amountPaise: 10_000, note: null, clientId: null },
      { id: "x4", date: "2025-12-01", amountPaise: 999, note: null, clientId: "imp:d" },
    ];
    expect(matchExisting(rows, existing)).toEqual([
      { kind: "duplicate", existingId: "x1" },
      { kind: "new" }, // the second chai: only one was logged
      { kind: "duplicate", existingId: "x2" }, // a day apart, same name
      { kind: "imported", existingId: "x4" },
      { kind: "new" },
    ]);
  });
});

import { blockingIssue, buildReview, dateSpan, type ReadingLike } from "./review";

describe("buildReview", () => {
  const food = "a".repeat(24);
  const bills = "b".repeat(24);
  const reading = (over: Partial<ReadingLike>): ReadingLike => ({
    image: 0,
    date: "2025-12-21",
    payee: "Swiggy",
    direction: "debit",
    status: "ok",
    amountPaise: 24_900,
    amountCheck: "ok",
    preview: "",
    ...over,
  });
  const ctx = {
    existing: [
      { id: "x1", date: "2025-12-18", amountPaise: 29_900, note: "Airtel", categoryId: bills, clientId: null },
    ],
    history: [
      { note: "Swiggy dinner", categoryId: food },
      { note: "Swiggy", categoryId: food },
    ],
  };

  const review = buildReview(
    [
      reading({}),
      reading({ payee: "Ramesh", amountPaise: 150_000, direction: "credit" }),
      reading({ payee: "Airtel Prepaid", date: "2025-12-18", amountPaise: 29_900 }),
      reading({ payee: "HP Petrol", amountCheck: "unclear" }),
      reading({ payee: "Jio", status: "failed" }),
      reading({ image: 1 }), // the Swiggy row again, from an overlapping screenshot
    ],
    ctx,
    new Set([food, bills]),
  );

  it("sorts rows into sections, only new ones ticked", () => {
    expect(review.rows.map((r) => [r.payee, r.section, r.selected])).toEqual([
      ["Swiggy", "new", true],
      ["HP Petrol", "check", false],
      ["Airtel Prepaid", "logged", false],
      ["Ramesh", "skipped", false],
      ["Jio", "skipped", false],
    ]);
    expect(review.rows.find((r) => r.payee === "Ramesh")!.skipReason).toBe("money-in");
    expect(review.rows.find((r) => r.payee === "Jio")!.skipReason).toBe("failed");
  });

  it("drops rows repeated across screenshots", () => {
    expect(review.repeats).toBe(1);
  });

  it("suggests categories from past notes", () => {
    expect(review.rows[0]!.categoryId).toBe(food);
    expect(review.rows.find((r) => r.payee === "HP Petrol")!.categoryId).toBeNull();
  });

  it("explains what blocks saving", () => {
    expect(blockingIssue(review.rows)).toBeNull();
    const rows = review.rows.map((r) => ({ ...r, selected: r.section !== "skipped" }));
    expect(blockingIssue(rows)).toBe("Pick a category for 2 payments.");
    expect(blockingIssue(rows.map((r) => ({ ...r, selected: false })))).toBe(
      "Tick at least one payment to add.",
    );
  });

  it("spans the dates read", () => {
    expect(dateSpan([{ date: "2025-12-21" }, { date: null }, { date: "2025-11-02" }])).toEqual({
      start: "2025-11-02",
      end: "2025-12-21",
    });
    expect(dateSpan([{ date: null }])).toBeNull();
  });
});

import { isLabelLine, isNoiseRow } from "./parse";

/** Geometry from real phone screenshots (924px wide), names made up. */
describe("real layouts", () => {
  const today = { today: new Date(Date.UTC(2026, 11, 22)) };

  it("BHIM: label above the name, amount on the name line", () => {
    const words = [
      W("December", 39, 745, 230, 780), W("2026", 240, 745, 312, 780),
      W("Spend", 591, 745, 680, 780), W("analytics", 690, 745, 826, 780),
      W("Money", 162, 843, 250, 870), W("sent", 258, 843, 310, 870), W("to", 318, 843, 343, 870),
      W("Asha", 162, 900, 260, 937), W("Traders", 270, 900, 382, 937),
      W("22", 162, 965, 198, 993), W("Dec,", 206, 965, 268, 993), W("12:09", 278, 965, 350, 993), W("AM", 358, 965, 381, 993),
      W("%24", 822, 873, 884, 905),
      W("Money", 162, 1106, 250, 1133), W("sent", 258, 1106, 310, 1133), W("to", 318, 1106, 343, 1133),
      W("Mr", 162, 1163, 205, 1200), W("K", 215, 1163, 235, 1200), W("Varma", 245, 1163, 440, 1200),
      W("21", 162, 1228, 198, 1256), W("Dec,", 206, 1228, 268, 1256), W("7:52", 278, 1228, 340, 1256), W("PM", 348, 1228, 360, 1256),
      W("338", 822, 1136, 884, 1168),
      // an ad between rows
      W("2-Hour", 113, 1370, 250, 1405), W("Workshop", 450, 1370, 652, 1405),
    ];
    const anchors = findAmountAnchors(words, 924);
    const rows = groupRows(words, anchors);
    const years = findYearHeaders(words);
    expect(years).toEqual([{ y: 745, year: 2026 }]);
    const parsed = rows.map((r) => interpretRow(r.lines, null, { ...today, yearHint: 2026 }));
    expect(parsed).toEqual([
      { date: "2026-12-22", payee: "Asha Traders", direction: "debit", status: "ok" },
      { date: "2026-12-21", payee: "Mr K Varma", direction: "debit", status: "ok" },
    ]);
    expect(rows[1]!.lines.join(" ")).not.toMatch(/Workshop/);
  });

  it("GPay: a wrapped name keeps its date; the month total is noise", () => {
    const words = [
      W("2026", 58, 472, 124, 498), W("December", 58, 512, 304, 560), W("%24,161.47", 641, 493, 866, 540),
      W("Leela", 190, 660, 300, 697), W("Nair", 310, 660, 430, 697), W("+", 710, 667, 730, 690), W("%127.35", 740, 660, 866, 697),
      W("21", 190, 718, 222, 748), W("December", 232, 718, 394, 748),
      W("Kerala", 190, 1020, 300, 1057), W("Bus", 310, 1020, 380, 1057), W("Service", 390, 1020, 520, 1057),
      W("Co", 190, 1077, 240, 1114), W("%278", 784, 1020, 866, 1057),
      W("20", 190, 1135, 222, 1165), W("December", 232, 1135, 404, 1165),
      W("RAVI", 190, 1257, 280, 1294), W("K.P", 290, 1257, 442, 1294), W("%800", 773, 1257, 866, 1294),
      W("19", 190, 1315, 222, 1345), W("December", 232, 1315, 396, 1345),
    ];
    const anchors = findAmountAnchors(words, 924);
    expect(anchors.map((a) => a.text)).toEqual(["%24,161.47", "+%127.35", "%278", "%800"]);
    const rows = groupRows(words, anchors);
    const headers = findYearHeaders(words);
    expect(headers).toEqual([{ y: 472, year: 2026 }]);
    const parsed = rows.map((r) => interpretRow(r.lines, r.anchor.text.startsWith("+") ? "+" : null, { ...today, yearHint: 2026 }));
    expect(isNoiseRow(rows[0]!.lines, parsed[0]!)).toBe(true);
    expect(parsed.slice(1)).toEqual([
      { date: "2026-12-21", payee: "Leela Nair", direction: "credit", status: "ok" },
      { date: "2026-12-20", payee: "Kerala Bus Service Co", direction: "debit", status: "ok" },
      { date: "2026-12-19", payee: "RAVI K.P", direction: "debit", status: "ok" },
    ]);
  });

  it("a header above the label never joins the name", () => {
    const parsed = interpretRow(
      ["December 2026 Spend analytics >", "Money sent to", "Asha Traders", "0", "22 Dec, 12:09 AM", "2-Hour Workshop"],
      null,
      today,
    );
    expect(parsed.payee).toBe("Asha Traders");
    expect(parsed.date).toBe("2026-12-22");
  });

  it("labels and noise", () => {
    expect(isLabelLine("Money sent to")).toBe(true);
    expect(isLabelLine("Paid to")).toBe(true);
    expect(isLabelLine("Received from")).toBe(true);
    expect(isLabelLine("Asha Traders")).toBe(false);
    const p = (payee: string | null) => ({ date: null, payee, direction: "debit" as const, status: "ok" as const });
    expect(isNoiseRow(["Total Cashback EARNED"], p("Total Cashback EARNED"))).toBe(true);
    expect(isNoiseRow(["3:43 5G"], p(null))).toBe(true);
    expect(isNoiseRow(["Asha Traders"], p("Asha Traders"))).toBe(false); // date unread: kept, to check
  });
});
