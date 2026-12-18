import { describe, expect, it } from "vitest";
import { isJsonContentType, readJsonBody } from "./body";

const req = (body: string, type: string | null = "application/json") =>
  new Request("http://x/api", {
    method: "POST",
    body,
    headers: type ? { "content-type": type } : {},
  });

describe("readJsonBody", () => {
  it("accepts JSON content types", () => {
    expect(isJsonContentType("application/json; charset=utf-8")).toBe(true);
    expect(isJsonContentType("application/merge-patch+json")).toBe(true);
    expect(isJsonContentType("text/plain")).toBe(false);
    expect(isJsonContentType(null)).toBe(false);
  });

  it("415 for non-JSON content type", async () => {
    const r = await readJsonBody(req("{}", "text/plain"), 100);
    expect(r).toMatchObject({ ok: false, code: "UNSUPPORTED_MEDIA_TYPE" });
  });

  it("413 when the body exceeds the cap", async () => {
    const r = await readJsonBody(req(JSON.stringify({ a: "x".repeat(200) })), 100);
    expect(r).toMatchObject({ ok: false, code: "PAYLOAD_TOO_LARGE" });
  });

  it("400 for malformed or empty JSON", async () => {
    expect(await readJsonBody(req("{nope"), 100)).toMatchObject({ code: "BAD_JSON" });
    expect(await readJsonBody(req(""), 100)).toMatchObject({ code: "BAD_JSON" });
  });

  it("parses valid JSON", async () => {
    expect(await readJsonBody(req('{"a":1}'), 100)).toEqual({
      ok: true,
      value: { a: 1 },
    });
  });
});
