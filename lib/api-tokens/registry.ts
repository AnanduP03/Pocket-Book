/**
 * Single source of truth for the external REST API surface.
 *
 * Drives three consumers that must never drift apart:
 *   1. the Settings → API tokens UI (per-resource action checkboxes),
 *   2. `requireToken` enforcement (method → action → `resource:action`),
 *   3. the token-details "developer docs" view (URL · method · scope · body).
 *
 * Isomorphic on purpose — no server-only or Node imports — so the client
 * settings panel and the edge middleware can both read it.
 */

export type ScopeAction = "read" | "write";

export type ApiField = {
  name: string;
  /** Developer-facing type hint shown in the docs view, e.g. "int", "ISO8601". */
  type: string;
  optional?: boolean;
};

export type ApiResource = {
  key: string;
  /** Human label for the settings UI. */
  label: string;
  /** Path under the app origin, e.g. "/api/v1/variable". */
  path: string;
  /** HTTP method backing each supported action. A resource may support only
   *  read (e.g. a lookup) or both read and write. */
  methods: Partial<Record<ScopeAction, string>>;
  /** Query params accepted by the read (GET) endpoint. */
  query?: ApiField[];
  /** Request-body shape for the write endpoint. */
  body?: ApiField[];
  /** Short response-shape hint for the read endpoint. */
  returns?: string;
};

export const API_RESOURCES: Record<string, ApiResource> = {
  variable: {
    key: "variable",
    label: "Variable expenses",
    path: "/api/v1/variable",
    methods: { read: "GET", write: "POST" },
    query: [
      { name: "limit", type: "int", optional: true },
      { name: "skip", type: "int", optional: true },
    ],
    body: [
      { name: "amountPaise", type: "int" },
      { name: "categoryId", type: "string" },
      { name: "date", type: "ISO8601" },
      { name: "currency", type: "string(3)", optional: true },
      { name: "note", type: "string", optional: true },
      { name: "tags", type: "string[]", optional: true },
    ],
  },
  categories: {
    key: "categories",
    label: "Categories",
    path: "/api/v1/categories",
    methods: { read: "GET" },
    query: [{ name: "type", type: '"Fixed" | "Variable"', optional: true }],
    returns: "[{ id, name, type, icon, color }]",
  },
};

export const API_RESOURCE_KEYS: string[] = Object.keys(API_RESOURCES);

/** Build the canonical scope string, e.g. `("variable", "write") → "variable:write"`. */
export function scopeFor(resource: string, action: ScopeAction): string {
  return `${resource}:${action}`;
}

/** GET reads; every other verb writes. */
export function actionForMethod(method: string): ScopeAction {
  return method.toUpperCase() === "GET" ? "read" : "write";
}

/** Actions a resource actually supports (has a backing HTTP method for). */
export function availableActions(resource: ApiResource): ScopeAction[] {
  return (["read", "write"] as ScopeAction[]).filter(
    (a) => resource.methods[a],
  );
}

/** Every valid scope string across all resources — used to validate token input. */
export const ALL_SCOPES: string[] = Object.values(API_RESOURCES).flatMap((r) =>
  availableActions(r).map((a) => scopeFor(r.key, a)),
);

export function isValidScope(scope: string): boolean {
  return ALL_SCOPES.includes(scope);
}
