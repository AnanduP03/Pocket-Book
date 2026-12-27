import { z } from "zod";
import { OBJECT_ID_RE } from "@/lib/action-result";
import {
  calendarDateSchema,
  calendarDateStringSchema,
} from "@/features/shared/date-schema";
import { paidWithSchema } from "@/features/cards/schema";
import { inGroupSchema } from "@/features/groups/schema";

/** Max ids accepted by the bulk actions (delete / re-categorise). */
export const MAX_BULK_IDS = 500;

export const objectIdSchema = z
  .string()
  .regex(OBJECT_ID_RE, "Invalid id");

const categoryIdSchema = z
  .string()
  .min(1, "Pick a category")
  .regex(OBJECT_ID_RE, "Pick a category");

/** See `calendarDateSchema`: Date | YYYY-MM-DD | ISO → UTC midnight. */
export const expenseDateSchema = calendarDateSchema;

/** Form schema (react-hook-form works with `Date` values). */
export const variableInputSchema = z.object({
  date: z.date(),
  amountPaise: z.number().int().positive("Enter a positive amount"),
  currency: z.string().length(3),
  categoryId: categoryIdSchema,
  note: z.string().trim().max(280).nullable(),
  tags: z
    .array(z.string().trim().min(1).max(24))
    .max(6, "Up to 6 tags")
    .optional(),
  /** The card it was paid with; null or absent = UPI, cash or bank. */
  cardId: paidWithSchema,
  /** What it was for (a trip, the bike); null = no group. */
  groupId: inGroupSchema,
  /** Idempotency key for retried / offline-queued logs. */
  clientId: z
    .string()
    .min(8)
    .max(64)
    .refine((v) => !v.startsWith("rcv:"), "Invalid client id")
    .optional(),
});

export type VariableInput = z.infer<typeof variableInputSchema>;

/**
 * Server-action schema: same fields as the form, but `date` is normalised
 * to UTC midnight and may also arrive as a string (offline-queue replays).
 */
export const variableActionInputSchema = variableInputSchema.extend({
  date: expenseDateSchema,
});

/**
 * JSON-friendly variant used by the external `/api/v1/variable` route.
 * JSON can't carry a `Date`, so `date` is a `YYYY-MM-DD` or ISO-8601 string
 * (normalised to UTC midnight; numbers are rejected);
 * `currency` (the user's own)/`note`/`tags` get sensible defaults so a minimal POST body
 * (amount + category + date) is enough. `clientId` is an optional
 * idempotency key (see `createVariableIdempotent`).
 */
export const variableApiInputSchema = z.object({
  amountPaise: z.number().int().positive("Enter a positive amount"),
  categoryId: z.string().regex(OBJECT_ID_RE, "Invalid categoryId"),
  date: calendarDateStringSchema,
  /** Defaults to the user's currency (Settings); anything else is refused. */
  currency: z.string().length(3).optional(),
  note: z.string().trim().max(280).nullable().optional().default(null),
  tags: z.array(z.string().trim().min(1).max(24)).max(6).optional().default([]),
  clientId: z
    .string()
    .min(8)
    .max(64)
    .refine((v) => !v.startsWith("rcv:"), "Invalid client id")
    .optional(),
});

export type VariableApiInput = z.infer<typeof variableApiInputSchema>;

export const bulkIdsSchema = z
  .array(objectIdSchema)
  .max(MAX_BULK_IDS, `Select at most ${MAX_BULK_IDS} items`);
