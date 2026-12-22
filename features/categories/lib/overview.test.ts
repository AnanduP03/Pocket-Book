import { describe, expect, it } from "vitest";
import {
  EMPTY_STAT,
  buildSection,
  describeUse,
  isInUse,
  leastUsedColor,
  rowDetail,
  type CategoryStat,
} from "./overview";
import { suggestIcon } from "./suggest-icon";
import { iconLabel } from "./icons";

const cat = (id: string, name: string, type: "Fixed" | "Variable" = "Variable") => ({
  id,
  name,
  type,
  color: "#F9C8D9",
});
const stat = (s: Partial<CategoryStat>): CategoryStat => ({ ...EMPTY_STAT, ...s });

describe("buildSection", () => {
  it("ranks by this month's spend, then unused ones by name", () => {
    const cats = [cat("a", "Travel"), cat("b", "food"), cat("c", "Fuel"), cat("d", "Bills", "Fixed")];
    const s = buildSection(cats, { b: stat({ monthPaise: 800 }), c: stat({ monthPaise: 200 }) }, "Variable");
    expect(s.rows.map((r) => r.category.name)).toEqual(["food", "Fuel", "Travel"]);
    expect(s.rows.map((r) => r.share)).toEqual([1, 0.25, 0]);
    expect(s.totalPaise).toBe(1000);
  });

  it("uses the smoothed monthly cost for bill categories", () => {
    const s = buildSection(
      [cat("r", "Rent", "Fixed"), cat("i", "Insurance", "Fixed")],
      { r: stat({ monthlyBillPaise: 1_800_000, monthPaise: 5 }), i: stat({ monthlyBillPaise: 200_000 }) },
      "Fixed",
    );
    expect(s.rows.map((r) => r.amountPaise)).toEqual([1_800_000, 200_000]);
    expect(s.totalPaise).toBe(2_000_000);
  });

  it("gives every bar zero width when nothing is spent", () => {
    const s = buildSection([cat("a", "A"), cat("b", "B")], {}, "Variable");
    expect(s.rows.every((r) => r.share === 0)).toBe(true);
    expect(s.totalPaise).toBe(0);
  });
});

describe("usage text", () => {
  it("is in use when anything points at it", () => {
    expect(isInUse(EMPTY_STAT)).toBe(false);
    expect(isInUse(stat({ presetCount: 1 }))).toBe(true);
    expect(isInUse(stat({ billCount: 1 }))).toBe(true);
  });

  it("lists what would move", () => {
    expect(describeUse(stat({ entryCount: 14, presetCount: 1 }))).toBe("14 entries and 1 quick-log preset");
    expect(describeUse(stat({ entryCount: 1, billCount: 2, presetCount: 3 }))).toBe(
      "1 entry, 2 bills and 3 quick-log presets",
    );
    expect(describeUse(EMPTY_STAT)).toBe("");
  });

  it("describes the row", () => {
    expect(rowDetail("Variable", stat({ monthCount: 3, entryCount: 9 }))).toBe("3 entries this month");
    expect(rowDetail("Variable", stat({ entryCount: 9 }))).toBe("Nothing this month");
    expect(rowDetail("Variable", EMPTY_STAT)).toBe("Not used yet");
    expect(rowDetail("Fixed", stat({ billCount: 1 }))).toBe("1 bill");
    expect(rowDetail("Fixed", EMPTY_STAT)).toBe("No bills yet");
  });
});

describe("leastUsedColor", () => {
  const palette = ["#F9C8D9", "#FFD3B8", "#FCE8B2"];
  it("starts with the first colour", () => {
    expect(leastUsedColor(palette, [])).toBe("#F9C8D9");
  });
  it("picks the least used, ignoring case", () => {
    expect(leastUsedColor(palette, ["#f9c8d9", "#F9C8D9", "#FFD3B8"])).toBe("#FCE8B2");
    expect(leastUsedColor(palette, ["#F9C8D9", "#FFD3B8", "#FCE8B2", "#F9C8D9"])).toBe("#FFD3B8");
  });
});

describe("suggestIcon", () => {
  it.each([
    ["Groceries", "ShoppingCart"],
    ["Food", "Utensils"],
    ["Medicine", "Pill"],
    ["Health", "HeartPulse"],
    ["Fuel", "Fuel"],
    ["Electricity", "Zap"],
    ["Household", "Home"],
    ["EMI", "CreditCard"],
    ["Insurance", "ShieldCheck"],
    ["Investments", "PiggyBank"],
    ["Netflix", "Tv"],
    ["Mobile recharge", "Smartphone"],
    ["Education", "GraduationCap"],
  ])("%s → %s", (name, icon) => {
    expect(suggestIcon(name)).toBe(icon);
  });

  it("matches short words whole", () => {
    expect(suggestIcon("Education")).not.toBe("PawPrint");
    expect(suggestIcon("Cat food")).toBe("Utensils");
  });

  it("returns null when nothing fits", () => {
    expect(suggestIcon("Zzz")).toBeNull();
    expect(suggestIcon("a")).toBeNull();
  });
});

describe("iconLabel", () => {
  it("reads like words", () => {
    expect(iconLabel("ShoppingCart")).toBe("Shopping cart");
    expect(iconLabel("Gamepad2")).toBe("Gamepad");
    expect(iconLabel("Zap")).toBe("Zap");
  });
});
