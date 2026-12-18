import { z } from "zod";
import { calendarDateSchema } from "@/features/shared/date-schema";

/** Form schema (react-hook-form works with `Date` values). */
export const incomeInputSchema = z.object({
  amountPaise: z.number().int().positive("Enter a positive amount"),
  effectiveDate: z.date(),
  note: z.string().trim().max(280).nullable(),
});

export type IncomeInput = z.infer<typeof incomeInputSchema>;

/** Server-action schema: `effectiveDate` normalised to UTC midnight. */
export const incomeActionInputSchema = incomeInputSchema.extend({
  effectiveDate: calendarDateSchema,
});
