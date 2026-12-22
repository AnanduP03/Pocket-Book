import { describe, expect, it } from "vitest";
import { matchScore, parseAmountQuery, topMatches } from "./match";

describe("matchScore", () => {
  it("ranks whole prefix over word prefix over substring", () => {
    expect(matchScore("Netflix", "net")).toBe(3);
    expect(matchScore("Amazon Prime Video", "prime")).toBe(2);
    expect(matchScore("Spotify", "tif")).toBe(1);
    expect(matchScore("Rent", "food")).toBe(0);
  });
  it("is case- and accent-insensitive and needs every word", () => {
    expect(matchScore("Café Coffee Day", "cafe day")).toBe(2);
    expect(matchScore("Café Coffee Day", "cafe tea")).toBe(0);
  });
  it("treats regex characters literally and ignores blank queries", () => {
    expect(matchScore("a+b (c)", "+b (")).toBe(1);
    expect(matchScore("anything", "   ")).toBe(0);
    expect(matchScore(null, "x")).toBe(0);
  });
});

describe("parseAmountQuery", () => {
  it("reads rupee amounts in common forms", () => {
    expect(parseAmountQuery("240")).toBe(24_000);
    expect(parseAmountQuery("₹1,250")).toBe(125_000);
    expect(parseAmountQuery("1250.5")).toBe(125_050);
    expect(parseAmountQuery("Rs. 99")).toBe(9_900);
  });
  it("ignores text, zero and over-precise amounts", () => {
    for (const q of ["lunch", "0", "1.234", "12abc", ""]) expect(parseAmountQuery(q)).toBeNull();
  });
});

describe("topMatches", () => {
  it("orders by score, keeps input order for ties, applies the limit", () => {
    const items = ["Gym", "Gas bill", "Big gas", "Water"];
    expect(topMatches(items, "ga", (s) => [s], 2)).toEqual(["Gas bill", "Big gas"]);
  });
});
