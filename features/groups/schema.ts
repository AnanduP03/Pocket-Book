import { z } from "zod";
import { OBJECT_ID_RE } from "@/lib/action-result";
import { calendarDateSchema } from "@/features/shared/date-schema";

export const groupInputSchema = z
  .object({
    name: z.string().trim().min(1, "Give it a name").max(40, "Keep it under 40 characters"),
    startDate: calendarDateSchema.nullable(),
    endDate: calendarDateSchema.nullable(),
    plannedPaise: z.number().int().positive("Enter a positive amount").max(1e13, "That's more than we can track").nullable(),
    countsInBudgets: z.boolean(),
  })
  .refine((g) => !g.endDate || g.startDate, { message: "Pick the first day too", path: ["startDate"] })
  .refine((g) => !g.endDate || !g.startDate || g.endDate.getTime() >= g.startDate.getTime(), {
    message: "The last day can't be before the first",
    path: ["endDate"],
  });

/** Which group an expense or bill is in: an id, or null for none. */
export const inGroupSchema = z.string().regex(OBJECT_ID_RE, "Group not found").nullable().optional();
