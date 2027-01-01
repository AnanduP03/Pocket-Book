import { describe, expect, it } from "vitest";
import {
  MAX_AMOUNT_PAISE,
  apiDateSchema,
  idempotencyKeyHeader,
  logBody,
  variableCreateBody,
  variableListQuery,
  variablePatchBody,
} from "./schemas";
import { buildOpenApi } from "./openapi";
import {
  ALL_SCOPES,
  actionForMethod,
  allowedMethods,
} from "@/lib/api-tokens/registry";

const CAT = "665f1c2b9a1e4b0012345678";

describe("apiDateSchema", () => {
  it("accepts strict YYYY-MM-DD as UTC midnight", () => {
    expect(apiDateSchema.parse("2026-03-05").toISOString()).toBe(
      "2026-03-05T00:00:00.000Z",
    );
  });

  it.each(["2026-02-30", "2026-3-5", "2026-03-05T10:00:00Z", "05/03/2026", ""])(
    "rejects %j",
    (v) => {
      expect(apiDateSchema.safeParse(v).success).toBe(false);
    },
  );
});

describe("variableCreateBody", () => {
  const base = { amountPaise: 2500, categoryId: CAT, date: "2026-03-05" };

  it("defaults note/tags and leaves currency to the route", () => {
    // The route fills in the user's Settings currency (not a hard-coded INR),
    // and refuses any other: see currencyMismatch in features/shared/currency.
    const parsed = variableCreateBody.parse(base);
    expect(parsed).toMatchObject({ note: null, tags: [] });
    expect(parsed.currency).toBeUndefined();
  });

  it("accepts only a 3-letter currency code (the route checks it is the user's own)", () => {
    expect(variableCreateBody.safeParse({ ...base, currency: "USD" }).success).toBe(true);
    expect(variableCreateBody.safeParse({ ...base, currency: "US" }).success).toBe(false);
    expect(variableCreateBody.safeParse({ ...base, currency: "U$D" }).success).toBe(false);
  });

  it("bounds the amount", () => {
    expect(
      variableCreateBody.safeParse({ ...base, amountPaise: MAX_AMOUNT_PAISE + 1 }).success,
    ).toBe(false);
    expect(variableCreateBody.safeParse({ ...base, amountPaise: 1.5 }).success).toBe(false);
  });

  it("rejects unknown keys", () => {
    expect(variableCreateBody.safeParse({ ...base, userId: CAT }).success).toBe(false);
  });
});

describe("variablePatchBody", () => {
  it("requires at least one field", () => {
    expect(variablePatchBody.safeParse({}).success).toBe(false);
    expect(variablePatchBody.safeParse({ note: null }).success).toBe(true);
  });
});

describe("variableListQuery", () => {
  it("coerces limit and applies the default", () => {
    expect(variableListQuery.parse({}).limit).toBe(50);
    expect(variableListQuery.parse({ limit: "10" }).limit).toBe(10);
  });

  it("400s bad input", () => {
    expect(variableListQuery.safeParse({ limit: "0" }).success).toBe(false);
    expect(variableListQuery.safeParse({ limit: "abc" }).success).toBe(false);
    expect(variableListQuery.safeParse({ skip: "5" }).success).toBe(false);
    expect(
      variableListQuery.safeParse({ from: "2026-03-10", to: "2026-03-01" }).success,
    ).toBe(false);
  });
});

describe("logBody", () => {
  it("takes rupees as text or a number, and empty optional fields", () => {
    expect(logBody.parse({ amount: "1,250", category: "Food", label: "", payee: "", date: "" })).toEqual({
      amount: 125000, category: "Food", label: null, payee: null, date: undefined,
    });
    expect(logBody.parse({ amount: 99.5, category: "✓ Food" }).amount).toBe(9950);
  });
  it("refuses an empty amount or category", () => {
    expect(logBody.safeParse({ amount: "", category: "Food" }).success).toBe(false);
    expect(logBody.safeParse({ amount: "5", category: " " }).success).toBe(false);
  });
});

describe("idempotencyKeyHeader", () => {
  it("keeps the prefix used by Lent entries to itself", () => {
    expect(idempotencyKeyHeader.safeParse("rcv:12345678").success).toBe(false);
    expect(idempotencyKeyHeader.safeParse("abcdefgh").success).toBe(true);
  });
});

describe("registry", () => {
  it("derives Allow from endpoints", () => {
    expect(allowedMethods("/api/v1/variable")).toEqual(["GET", "POST"]);
    expect(allowedMethods("/api/v1/variable/{id}")).toEqual(["GET", "PATCH", "DELETE"]);
    expect(allowedMethods("/api/v1/categories")).toEqual(["GET"]);
  });

  it("keeps the scope list stable", () => {
    expect(ALL_SCOPES).toEqual([
      "log:write",
      "variable:read",
      "variable:write",
      "variable:change",
      "categories:read",
    ]);
    expect(actionForMethod("POST")).toBe("write");
    // An "Add" token must not be able to edit or delete.
    expect(actionForMethod("PATCH")).toBe("change");
    expect(actionForMethod("DELETE")).toBe("change");
    expect(actionForMethod("head")).toBe("read");
  });

  it("generates an OpenAPI document covering every endpoint", () => {
    const doc = buildOpenApi() as { paths: Record<string, Record<string, unknown>> };
    expect(Object.keys(doc.paths).sort()).toEqual([
      "/api/v1/categories",
      "/api/v1/log",
      "/api/v1/log/read",
      "/api/v1/variable",
      "/api/v1/variable/{id}",
    ]);
    expect(Object.keys(doc.paths["/api/v1/variable/{id}"]!)).toEqual([
      "get",
      "patch",
      "delete",
    ]);
  });
});
