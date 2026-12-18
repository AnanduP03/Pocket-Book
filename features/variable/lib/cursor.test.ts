import { describe, expect, it } from "vitest";
import { decodeVariableCursor, encodeVariableCursor } from "./cursor";

const ID = "65a1b2c3d4e5f6a7b8c9d0e1";

describe("variable keyset cursor", () => {
  it("round-trips date + id", () => {
    const date = new Date("2026-03-05T00:00:00.000Z");
    const decoded = decodeVariableCursor(encodeVariableCursor({ date, id: ID }));
    expect(decoded).not.toBeNull();
    expect(decoded?.date.toISOString()).toBe(date.toISOString());
    expect(decoded?.id).toBe(ID);
  });

  it("lower-cases ids", () => {
    const c = encodeVariableCursor({
      date: new Date(0),
      id: ID.toUpperCase(),
    });
    expect(decodeVariableCursor(c)?.id).toBe(ID);
  });

  it("rejects malformed input", () => {
    expect(decodeVariableCursor(null)).toBeNull();
    expect(decodeVariableCursor(123)).toBeNull();
    expect(decodeVariableCursor("")).toBeNull();
    expect(decodeVariableCursor("abc_" + ID)).toBeNull();
    expect(decodeVariableCursor("123_nothex")).toBeNull();
    expect(decodeVariableCursor(`123_${ID}_extra`)).toBeNull();
    expect(decodeVariableCursor({ $gt: "" })).toBeNull();
  });
});
