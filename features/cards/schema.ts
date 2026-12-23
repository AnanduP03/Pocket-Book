import { z } from "zod";
import { OBJECT_ID_RE } from "@/lib/action-result";
import { calendarDateSchema } from "@/features/shared/date-schema";

export const cardInputSchema = z.object({
  name: z.string().trim().min(1, "Give the card a name").max(40, "Keep it under 40 characters"),
  statementDay: z
    .number({ error: "Pick the statement day" })
    .int()
    .min(1, "Pick a day from 1 to 31")
    .max(31, "Pick a day from 1 to 31"),
  dueDays: z
    .number({ error: "Enter the days to pay" })
    .int()
    .min(1, "At least 1 day")
    .max(60, "At most 60 days"),
});

export type CardInput = z.infer<typeof cardInputSchema>;

const cardIdSchema = z.string().regex(OBJECT_ID_RE, "Card not found");

export const statementRefSchema = z.object({
  cardId: cardIdSchema,
  closesOn: calendarDateSchema,
});

export const markPaidSchema = statementRefSchema.extend({
  amountPaise: z.number().int().min(0, "Amount can't be negative").max(1e13, "That's more than we can track"),
  paidOn: calendarDateSchema,
});

/** The bank's bill amount; null goes back to what's logged. */
export const billAmountSchema = statementRefSchema.extend({
  billedPaise: z
    .number()
    .int()
    .min(0, "Amount can't be negative")
    .max(1e13, "That's more than we can track")
    .nullable(),
});

/** How an expense or bill was paid: a card id, or null for UPI / cash / bank. */
export const paidWithSchema = cardIdSchema.nullable().optional();
