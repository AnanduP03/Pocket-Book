/**
 * Zod schemas for the external REST API (`/api/v1/*`). Isomorphic: imported
 * by the route handlers (validation), the registry (docs / settings UI) and
 * the OpenAPI generator, so the contract is defined exactly once.
 */
import { z } from "zod";
import { OBJECT_ID_RE } from "@/lib/action-result";
import { normalizeDateInput } from "@/lib/format/date";

/** ₹1,00,00,000 (one crore) in paise — a sanity bound, not a business rule. */
export const MAX_AMOUNT_PAISE = 1_000_000_000;
export const MAX_LIST_LIMIT = 200;
export const DEFAULT_LIST_LIMIT = 50;
/** Max accepted JSON body size for write endpoints. */
export const MAX_BODY_BYTES = 16 * 1024;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Strict calendar date `YYYY-MM-DD` → UTC-midnight `Date`. Nothing else. */
export const apiDateSchema = z
  .string({ error: "Expected a YYYY-MM-DD date" })
  .regex(DATE_RE, "Expected a YYYY-MM-DD date")
  .transform((v, ctx) => {
    const d = normalizeDateInput(v);
    if (!d) {
      ctx.addIssue({ code: "custom", message: "Not a real calendar date" });
      return z.NEVER;
    }
    return d;
  })
  .meta({ format: "date", example: "2026-03-05" });

export const objectIdParam = z
  .string()
  .regex(OBJECT_ID_RE, "Expected a 24-character hex id")
  .meta({ example: "665f1c2b9a1e4b0012345678" });

const amountPaise = z
  .number({ error: "amountPaise must be a number" })
  .int("amountPaise must be an integer (paise)")
  .positive("amountPaise must be positive")
  .max(MAX_AMOUNT_PAISE, `amountPaise must be at most ${MAX_AMOUNT_PAISE}`)
  .meta({ description: "Amount in paise (₹1 = 100)", example: 25000 });

const note = z.string().trim().max(280).nullable();
const tags = z.array(z.string().trim().min(1).max(24)).max(6);

/** POST /api/v1/variable body. Unknown keys are rejected. */
export const variableCreateBody = z.strictObject({
  amountPaise,
  categoryId: objectIdParam.describe("A category of type Variable"),
  date: apiDateSchema,
  currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/, "currency must be a 3-letter ISO code")
    .optional()
    .meta({
      description:
        "Defaults to your Settings currency. Any other currency is refused: amounts are never mixed without a conversion.",
    }),
  note: note.optional().default(null),
  tags: tags.optional().default([]),
});

/** PATCH /api/v1/variable/{id} body: any subset, at least one field. */
export const variablePatchBody = z
  .strictObject({
    amountPaise: amountPaise.optional(),
    categoryId: objectIdParam.optional(),
    date: apiDateSchema.optional(),
    note: note.optional(),
    tags: tags.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Provide at least one field to update",
  });

const limitParam = z.coerce
  .number({ error: "limit must be an integer" })
  .int("limit must be an integer")
  .min(1)
  .max(MAX_LIST_LIMIT)
  .default(DEFAULT_LIST_LIMIT);

/** GET /api/v1/variable query. */
export const variableListQuery = z
  .strictObject({
    limit: limitParam,
    cursor: z
      .string()
      .max(64)
      .optional()
      .describe("Opaque `page.nextCursor` from the previous response"),
    from: apiDateSchema.optional().describe("Inclusive start date"),
    to: apiDateSchema.optional().describe("Inclusive end date"),
    categoryId: objectIdParam.optional(),
    q: z.string().trim().min(1).max(100).optional().describe("Search notes"),
  })
  .refine((v) => !v.from || !v.to || v.from.getTime() <= v.to.getTime(), {
    message: "from must be on or before to",
    path: ["from"],
  });

/** GET /api/v1/categories query. */
export const categoriesListQuery = z.strictObject({
  type: z.enum(["Fixed", "Variable"]).optional(),
});

/** Idempotency-Key request header (POST /api/v1/variable). */
export const idempotencyKeyHeader = z
  .string()
  .regex(
    /^[A-Za-z0-9._:-]{8,64}$/,
    "Idempotency-Key must be 8–64 chars of [A-Za-z0-9._:-]",
  );

/** Response shapes (documentation only; routes build these directly). */
export const variableItemSchema = z.object({
  id: z.string(),
  date: z.string().meta({ format: "date" }),
  amountPaise: z.number().int(),
  currency: z.string().meta({ description: "ISO code; always your Settings currency" }),
  categoryId: z.string(),
  note: z.string().nullable(),
  tags: z.array(z.string()),
  createdAt: z.string().meta({ format: "date-time" }),
  updatedAt: z.string().meta({ format: "date-time" }),
});

export const categoryItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(["Fixed", "Variable"]),
  icon: z.string(),
  color: z.string(),
});

/** Turn a URLSearchParams into a plain object for zod (last value wins). */
export function searchParamsToObject(
  params: URLSearchParams,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of params) out[k] = v;
  return out;
}
