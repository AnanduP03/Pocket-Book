import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  API_ERROR_CODES,
  API_ERROR_STATUS,
  apiError,
  apiOk,
  methodNotAllowed,
  toApiDate,
  validationDetails,
  wwwAuthenticate,
} from "./response";

describe("error mapping", () => {
  it("maps every code to an HTTP error status", () => {
    for (const code of API_ERROR_CODES) {
      expect(API_ERROR_STATUS[code]).toBeGreaterThanOrEqual(400);
    }
    expect(API_ERROR_STATUS.RATE_LIMITED).toBe(429);
    expect(API_ERROR_STATUS.UNSUPPORTED_MEDIA_TYPE).toBe(415);
    expect(API_ERROR_STATUS.PAYLOAD_TOO_LARGE).toBe(413);
  });

  it("adds WWW-Authenticate on 401/403 auth errors only", async () => {
    const res = apiError("INVALID_TOKEN", "nope");
    expect(res.status).toBe(401);
    expect(res.headers.get("WWW-Authenticate")).toContain('error="invalid_token"');
    expect(apiError("NOT_FOUND", "x").headers.get("WWW-Authenticate")).toBeNull();
    expect(wwwAuthenticate("NO_TOKEN")).toBe('Bearer realm="pocketbook"');
    expect(wwwAuthenticate("INSUFFICIENT_SCOPE", "variable:write")).toContain(
      'scope="variable:write"',
    );
    expect(await res.json()).toEqual({
      ok: false,
      error: { code: "INVALID_TOKEN", message: "nope" },
    });
  });

  it("includes field and issues when given", async () => {
    const res = apiError("VALIDATION", "bad", {
      field: "date",
      issues: [{ path: "date", message: "bad" }],
    });
    expect((await res.json()).error).toEqual({
      code: "VALIDATION",
      message: "bad",
      field: "date",
      issues: [{ path: "date", message: "bad" }],
    });
  });

  it("builds a JSON 405 with Allow", async () => {
    const res = methodNotAllowed(["GET", "POST"]);
    expect(res.status).toBe(405);
    expect(res.headers.get("Allow")).toBe("GET, POST");
    expect((await res.json()).error.code).toBe("METHOD_NOT_ALLOWED");
  });
});

describe("validationDetails", () => {
  it("names the first failing field and lists all issues", () => {
    const r = z
      .object({ a: z.number(), b: z.object({ c: z.string() }) })
      .safeParse({ a: "x", b: { c: 1 } });
    expect(r.success).toBe(false);
    const d = validationDetails(r.error!);
    expect(d.field).toBe("a");
    expect(d.message).toMatch(/^a: /);
    expect(d.issues.map((i) => i.path)).toEqual(["a", "b.c"]);
  });

  it("handles root-level issues without a field", () => {
    const r = z.string().safeParse(1);
    const d = validationDetails(r.error!);
    expect(d.field).toBeUndefined();
  });
});

describe("apiOk / toApiDate", () => {
  it("wraps data and optional page", async () => {
    const res = apiOk([1], { page: { limit: 1, nextCursor: null }, status: 200 });
    expect(await res.json()).toEqual({
      ok: true,
      data: [1],
      page: { limit: 1, nextCursor: null },
    });
  });

  it("formats UTC calendar dates", () => {
    expect(toApiDate(new Date("2026-03-05T00:00:00.000Z"))).toBe("2026-03-05");
  });
});
