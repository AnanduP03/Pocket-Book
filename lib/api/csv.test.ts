import { describe, expect, it } from "vitest";
import { csvCell, neutraliseFormula, rowsToCsv } from "./csv";

describe("csv formula-injection guard", () => {
  it.each(["=1+1", "+cmd", "-2+3", "@SUM(A1)", "\tx", "\rx"])(
    "prefixes %j with a quote",
    (s) => {
      expect(neutraliseFormula(s).startsWith("'")).toBe(true);
    },
  );

  it("leaves ordinary text alone", () => {
    expect(neutraliseFormula("Lunch")).toBe("Lunch");
    expect(neutraliseFormula("a=b")).toBe("a=b");
  });

  it("does not touch numbers, booleans or dates", () => {
    expect(csvCell(-500)).toBe("-500");
    expect(csvCell(true)).toBe("true");
    expect(csvCell(new Date("2026-01-02T00:00:00Z"))).toBe(
      "2026-01-02T00:00:00.000Z",
    );
  });

  it("guards and then quotes when needed", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell("-1,2")).toBe(`"'-1,2"`);
  });

  it("quotes commas, quotes, newlines and CR", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("a\nb")).toBe('"a\nb"');
    expect(csvCell("a\rb")).toBe('"a\rb"');
  });

  it("joins arrays and guards the joined string", () => {
    expect(csvCell(["=x", "y"])).toBe(`"'=x,y"`);
  });

  it("renders null/undefined as empty", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });
});

describe("rowsToCsv", () => {
  it("writes header + rows", () => {
    expect(rowsToCsv([{ a: 1, b: "@x" }], ["a", "b"])).toBe("a,b\n1,'@x\n");
    expect(rowsToCsv([], ["a"])).toBe("a\n");
  });
});
