import { describe, expect, it } from "vitest";
import { addRupeeColumns, paiseToRupeesCell, parseCsv } from "./export-download";
import { crc32, createZip } from "./zip";

describe("parseCsv", () => {
  it("handles quotes, commas and newlines inside cells", () => {
    expect(parseCsv('a,b\n"x, ""y""","line1\nline2"\n')).toEqual([
      ["a", "b"],
      ['x, "y"', "line1\nline2"],
    ]);
  });
});

describe("paiseToRupeesCell", () => {
  it("formats integer paise exactly", () => {
    expect(paiseToRupeesCell("12345")).toBe("123.45");
    expect(paiseToRupeesCell("5")).toBe("0.05");
    expect(paiseToRupeesCell("-250")).toBe("-2.50");
    expect(paiseToRupeesCell("")).toBe("");
  });
});

describe("addRupeeColumns", () => {
  it("adds a Rupees column after each Paise column", () => {
    const csv = 'id,amountPaise,note\n1,10050,"a, b"\n2,,\n';
    expect(addRupeeColumns(csv)).toBe(
      'id,amountPaise,amountRupees,note\n1,10050,100.50,"a, b"\n2,,,\n',
    );
  });
  it("leaves CSVs without money columns unchanged", () => {
    const csv = "id,name\n1,Food\n";
    expect(addRupeeColumns(csv)).toBe(csv);
  });
});

describe("zip", () => {
  it("computes the standard CRC-32", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
  it("writes local headers and an end-of-central-directory record", () => {
    const zip = createZip([
      { name: "a.csv", data: new TextEncoder().encode("x") },
      { name: "b.csv", data: new TextEncoder().encode("yy") },
    ]);
    const v = new DataView(zip.buffer);
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    const eocd = zip.length - 22;
    expect(v.getUint32(eocd, true)).toBe(0x06054b50);
    expect(v.getUint16(eocd + 10, true)).toBe(2);
  });
});
