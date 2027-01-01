/**
 * Single source of truth for the external REST API surface.
 *
 * Drives every consumer that must never drift apart:
 *   1. the Settings → API tokens UI (per-resource action checkboxes),
 *   2. `requireToken` enforcement (method → action → `resource:action`),
 *   3. the token-details "developer docs" view (URL · method · scope · body),
 *   4. the JSON 405 `Allow` header on every route (`allowedMethods`),
 *   5. the generated OpenAPI document (GET /api/v1/openapi.json).
 *
 * Isomorphic on purpose — no server-only or Node imports — so the client
 * settings panel can read it. The zod schemas it references are isomorphic too.
 */
import type { ZodType } from "zod";
import {
  categoriesListQuery,
  categoryItemSchema,
  logBody,
  logReadBody,
  logReadResult,
  logResult,
  variableCreateBody,
  variableItemSchema,
  variableListQuery,
  variablePatchBody,
} from "@/lib/api/schemas";

/** write = add new entries; change = edit and delete existing ones. */
export type ScopeAction = "read" | "write" | "change";
export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export type ApiField = {
  name: string;
  /** Developer-facing type hint shown in the docs view, e.g. "int", "YYYY-MM-DD". */
  type: string;
  optional?: boolean;
  description?: string;
};

export type ApiEndpoint = {
  method: HttpMethod;
  /** OpenAPI-style path, e.g. "/api/v1/variable/{id}". */
  path: string;
  summary: string;
  /** Success status code. */
  status: 200 | 201 | 204;
  query?: ApiField[];
  headers?: ApiField[];
  body?: ApiField[];
  /** Short response-shape hint for the docs view. */
  returns?: string;
  querySchema?: ZodType;
  bodySchema?: ZodType;
  /** Schema of `data` in the success envelope (array when `list`). */
  responseSchema?: ZodType;
  list?: boolean;
};

export type ApiResource<K extends string = string> = {
  key: K;
  /** Human label for the settings UI. */
  label: string;
  /** Every endpoint of this resource. */
  endpoints: ApiEndpoint[];
};

const variableQuery: ApiField[] = [
  { name: "limit", type: "int 1–200", optional: true, description: "Default 50" },
  { name: "cursor", type: "string", optional: true, description: "page.nextCursor from the previous page" },
  { name: "from", type: "YYYY-MM-DD", optional: true },
  { name: "to", type: "YYYY-MM-DD", optional: true },
  { name: "categoryId", type: "id", optional: true },
  { name: "q", type: "string", optional: true, description: "Search notes" },
];

const variableBody: ApiField[] = [
  { name: "amountPaise", type: "int (1–1000000000)" },
  { name: "categoryId", type: "id (Variable category)" },
  { name: "date", type: "YYYY-MM-DD" },
  { name: "currency", type: "your Settings currency (default; others refused)", optional: true },
  { name: "note", type: "string ≤280 | null", optional: true },
  { name: "tags", type: "string[] ≤6", optional: true },
];

const variableReturns =
  "{ id, date: YYYY-MM-DD, amountPaise, currency, categoryId, note, tags, createdAt, updatedAt }";

const idempotencyHeader: ApiField = {
  name: "Idempotency-Key",
  type: "string 8–64",
  optional: true,
  description:
    "Retry-safe create: a repeat returns the original row with 200 and Idempotent-Replay: true",
};

export type ApiResourceKey = "log" | "variable" | "categories";

export const API_RESOURCES: { [K in ApiResourceKey]: ApiResource<K> } = {
  log: {
    key: "log",
    label: "Log from a Shortcut",
    endpoints: [
      {
        method: "POST",
        path: "/api/v1/log/read",
        summary: "Read a payment screen's text and suggest a category; saves nothing",
        status: 200,
        body: [{ name: "text", type: "string ≤8000" }],
        returns: "{ question, amount, payee, date, categories: string[], suggested, alreadyLogged }",
        bodySchema: logReadBody,
        responseSchema: logReadResult,
      },
      {
        method: "POST",
        path: "/api/v1/log",
        summary: "Log an expense by rupees and category name",
        status: 201,
        body: [
          { name: "amount", type: "rupees, like 250" },
          { name: "category", type: "category name" },
          { name: "label", type: "string ≤280", optional: true },
          { name: "payee", type: "string ≤80", optional: true },
          { name: "date", type: "YYYY-MM-DD (default today)", optional: true },
        ],
        returns: "{ id, message, amountPaise, date, category, label, group }",
        bodySchema: logBody,
        responseSchema: logResult,
      },
    ],
  },
  variable: {
    key: "variable",
    label: "Spending",
    endpoints: [
      {
        method: "GET",
        path: "/api/v1/variable",
        summary: "List variable expenses, newest first (keyset paginated)",
        status: 200,
        query: variableQuery,
        returns: `[${variableReturns}] + page`,
        querySchema: variableListQuery,
        responseSchema: variableItemSchema,
        list: true,
      },
      {
        method: "POST",
        path: "/api/v1/variable",
        summary: "Log a variable expense",
        status: 201,
        headers: [idempotencyHeader],
        body: variableBody,
        returns: variableReturns,
        bodySchema: variableCreateBody,
        responseSchema: variableItemSchema,
      },
      {
        method: "GET",
        path: "/api/v1/variable/{id}",
        summary: "Get one variable expense",
        status: 200,
        returns: variableReturns,
        responseSchema: variableItemSchema,
      },
      {
        method: "PATCH",
        path: "/api/v1/variable/{id}",
        summary: "Update fields of a variable expense",
        status: 200,
        body: variableBody
          .filter((f) => f.name !== "currency")
          .map((f) => ({ ...f, optional: true })),
        returns: variableReturns,
        bodySchema: variablePatchBody,
        responseSchema: variableItemSchema,
      },
      {
        method: "DELETE",
        path: "/api/v1/variable/{id}",
        summary: "Delete a variable expense",
        status: 204,
      },
    ],
  },
  categories: {
    key: "categories",
    label: "Categories",
    endpoints: [
      {
        method: "GET",
        path: "/api/v1/categories",
        summary: "List categories (look up a categoryId)",
        status: 200,
        query: [{ name: "type", type: '"Fixed" | "Variable"', optional: true }],
        returns: "[{ id, name, type, icon, color }]",
        querySchema: categoriesListQuery,
        responseSchema: categoryItemSchema,
        list: true,
      },
    ],
  },
};

export const API_RESOURCE_KEYS = Object.keys(API_RESOURCES) as ApiResourceKey[];

/** Build the canonical scope string, e.g. `("variable", "write") → "variable:write"`. */
export function scopeFor(
  resource: ApiResourceKey | (string & {}),
  action: ScopeAction,
): string {
  return `${resource}:${action}`;
}

/** GET/HEAD read, POST adds, every other verb changes what's there. */
export function actionForMethod(method: string): ScopeAction {
  const m = method.toUpperCase();
  return m === "GET" || m === "HEAD" ? "read" : m === "POST" ? "write" : "change";
}

/** Actions a resource actually supports (has an endpoint for). */
export function availableActions(resource: ApiResource): ScopeAction[] {
  return (["read", "write", "change"] as ScopeAction[]).filter((a) =>
    resource.endpoints.some((e) => actionForMethod(e.method) === a),
  );
}

/** Methods registered for an exact OpenAPI-style path (for `Allow` / 405). */
export function allowedMethods(path: string): HttpMethod[] {
  const out: HttpMethod[] = [];
  for (const r of Object.values(API_RESOURCES)) {
    for (const e of r.endpoints) {
      if (e.path === path && !out.includes(e.method)) out.push(e.method);
    }
  }
  return out;
}

/** Every valid scope string across all resources — used to validate token input. */
export const ALL_SCOPES: string[] = API_RESOURCE_KEYS.flatMap((k) =>
  availableActions(API_RESOURCES[k]).map((a) => scopeFor(k, a)),
);

export function isValidScope(scope: string): boolean {
  return ALL_SCOPES.includes(scope);
}
