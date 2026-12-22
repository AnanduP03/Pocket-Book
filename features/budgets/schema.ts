import { z } from "zod";

export const budgetInputSchema = z.object({
  categoryId: z.string().regex(/^[a-f\d]{24}$/i, "Pick a category"),
  /** 0 removes the budget from this month on (history is kept). */
  amountPaise: z
    .number()
    .int()
    .min(0, "Budget can't be negative")
    .max(1e13, "That's more than we can track"),
  period: z.enum(["month", "year"]),
  rollover: z.boolean(),
});

export type BudgetInput = z.infer<typeof budgetInputSchema>;
