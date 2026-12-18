/**
 * OpenAPI 3.1 document generated from `lib/api-tokens/registry.ts` — the
 * registry stays the single source of truth; this only renders it. Pure.
 */
import { z, type ZodType } from "zod";
import {
  API_RESOURCES,
  actionForMethod,
  scopeFor,
  type ApiEndpoint,
  type ApiResourceKey,
} from "@/lib/api-tokens/registry";
import { API_ERROR_CODES, API_VERSION } from "@/lib/api/response";

type JsonSchema = Record<string, unknown>;

function toSchema(schema: ZodType): JsonSchema {
  const out = z.toJSONSchema(schema, {
    io: "input",
    unrepresentable: "any",
    target: "draft-2020-12",
  }) as JsonSchema;
  delete out.$schema;
  return out;
}

function queryParameters(schema: ZodType): JsonSchema[] {
  const js = toSchema(schema);
  const props = (js.properties ?? {}) as Record<string, JsonSchema>;
  const required = new Set((js.required as string[] | undefined) ?? []);
  return Object.entries(props).map(([name, s]) => ({
    name,
    in: "query",
    required: required.has(name),
    ...(typeof s.description === "string" ? { description: s.description } : {}),
    schema: s,
  }));
}

const errorEnvelope: JsonSchema = {
  type: "object",
  required: ["ok", "error"],
  properties: {
    ok: { const: false },
    error: {
      type: "object",
      required: ["code", "message"],
      properties: {
        code: { type: "string", enum: API_ERROR_CODES },
        message: { type: "string" },
        field: { type: "string" },
        issues: {
          type: "array",
          items: {
            type: "object",
            properties: { path: { type: "string" }, message: { type: "string" } },
          },
        },
      },
    },
  },
};

function successEnvelope(e: ApiEndpoint): JsonSchema {
  const item = e.responseSchema ? toSchema(e.responseSchema) : {};
  const data = e.list ? { type: "array", items: item } : item;
  const props: Record<string, unknown> = { ok: { const: true }, data };
  const queryProps = e.querySchema
    ? ((toSchema(e.querySchema).properties ?? {}) as Record<string, unknown>)
    : {};
  if (e.list && "cursor" in queryProps) {
    props.page = {
      type: "object",
      properties: {
        limit: { type: "integer" },
        nextCursor: { type: ["string", "null"] },
      },
    };
  }
  return { type: "object", required: ["ok", "data"], properties: props };
}

const errorRef = { $ref: "#/components/responses/Error" };

function operation(key: ApiResourceKey, e: ApiEndpoint): JsonSchema {
  const scope = scopeFor(key, actionForMethod(e.method));
  const parameters: JsonSchema[] = [];
  if (e.path.includes("{id}")) {
    parameters.push({
      name: "id",
      in: "path",
      required: true,
      schema: { type: "string", pattern: "^[0-9a-fA-F]{24}$" },
    });
  }
  if (e.querySchema) parameters.push(...queryParameters(e.querySchema));
  for (const h of e.headers ?? []) {
    parameters.push({
      name: h.name,
      in: "header",
      required: !h.optional,
      ...(h.description ? { description: h.description } : {}),
      schema: { type: "string" },
    });
  }

  const responses: Record<string, unknown> = {};
  if (e.status === 204) {
    responses["204"] = { description: "Deleted" };
  } else {
    responses[String(e.status)] = {
      description: e.returns ?? "OK",
      content: { "application/json": { schema: successEnvelope(e) } },
    };
    if (e.status === 201 && e.headers?.some((h) => h.name === "Idempotency-Key")) {
      responses["200"] = {
        description: "Idempotent replay (Idempotent-Replay: true)",
        content: { "application/json": { schema: successEnvelope(e) } },
      };
    }
  }
  for (const code of ["400", "401", "403", "404", "429", "500"]) {
    responses[code] = errorRef;
  }
  if (e.bodySchema) {
    responses["413"] = errorRef;
    responses["415"] = errorRef;
  }

  return {
    operationId: `${e.method.toLowerCase()}_${e.path
      .replace(/^\/api\/v1\//, "")
      .replace(/[{}]/g, "")
      .replace(/\W+/g, "_")}`,
    summary: e.summary,
    tags: [key],
    security: [{ bearer: [scope] }],
    "x-required-scope": scope,
    ...(parameters.length ? { parameters } : {}),
    ...(e.bodySchema
      ? {
          requestBody: {
            required: true,
            content: { "application/json": { schema: toSchema(e.bodySchema) } },
          },
        }
      : {}),
    responses,
  };
}

export function buildOpenApi(serverUrl?: string): JsonSchema {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const key of Object.keys(API_RESOURCES) as ApiResourceKey[]) {
    for (const e of API_RESOURCES[key].endpoints) {
      (paths[e.path] ??= {})[e.method.toLowerCase()] = operation(key, e);
    }
  }
  return {
    openapi: "3.1.0",
    info: {
      title: "Pocketbook API",
      version: API_VERSION,
      description:
        "Personal access token API. Money is integer paise; dates are YYYY-MM-DD (UTC calendar dates).",
    },
    ...(serverUrl ? { servers: [{ url: serverUrl }] } : {}),
    paths,
    components: {
      securitySchemes: {
        bearer: { type: "http", scheme: "bearer", description: "Personal access token (pb_…)" },
      },
      responses: {
        Error: {
          description: "Error envelope",
          content: { "application/json": { schema: errorEnvelope } },
        },
      },
    },
  };
}
