import { z } from "zod";

export const variableInputSchema = z.object({
  date: z.date(),
  amountPaise: z.number().int().positive("Enter a positive amount"),
  currency: z.string().length(3),
  categoryId: z.string().min(1, "Pick a category"),
  note: z.string().trim().max(280).nullable(),
  tags: z
    .array(z.string().trim().min(1).max(24))
    .max(6, "Up to 6 tags")
    .optional(),
});

export type VariableInput = z.infer<typeof variableInputSchema>;

/**
 * JSON-friendly variant used by the external `/api/v1/variable` route.
 * JSON can't carry a `Date`, so `date` is coerced from an ISO-8601 string;
 * `currency`/`note`/`tags` get sensible defaults so a minimal POST body
 * (amount + category + date) is enough.
 */
export const variableApiInputSchema = z.object({
  amountPaise: z.number().int().positive("Enter a positive amount"),
  categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid categoryId"),
  date: z.coerce.date(),
  currency: z.string().length(3).default("INR"),
  note: z.string().trim().max(280).nullable().optional().default(null),
  tags: z.array(z.string().trim().min(1).max(24)).max(6).optional().default([]),
});

export type VariableApiInput = z.infer<typeof variableApiInputSchema>;
