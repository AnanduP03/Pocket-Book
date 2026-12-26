import { describe, expect, it } from "vitest";
import { paiseToRupeesCell } from "./export-download";
import { crc32, createZip } from "./zip";

describe("paiseToRupeesCell", () => {
  it("formats integer paise exactly", () => {
    expect(paiseToRupeesCell("12345")).toBe("123.45");
    expect(paiseToRupeesCell("5")).toBe("0.05");
    expect(paiseToRupeesCell("-250")).toBe("-2.50");
    expect(paiseToRupeesCell("")).toBe("");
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
