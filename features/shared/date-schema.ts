import { z } from "zod";
import { normalizeDateInput } from "@/lib/format/date";

/**
 * Calendar date from a client: a `Date`, a strict `YYYY-MM-DD` string, or a
 * full ISO-8601 date-time. Always normalised to UTC midnight (the app's
 * storage convention); null, numbers, booleans and loose strings are
 * rejected. Use in server-side schemas; forms keep plain `z.date()`.
 */
export const calendarDateSchema = z
  .union([z.date(), z.string()], { error: "Pick a date" })
  .transform((v, ctx) => {
    const d = normalizeDateInput(v);
    if (!d) {
      ctx.addIssue({ code: "custom", message: "Invalid date" });
      return z.NEVER;
    }
    return d;
  });

/** JSON-only variant (REST bodies): a `YYYY-MM-DD` or ISO-8601 string. */
export const calendarDateStringSchema = z
  .string({ error: "date must be a YYYY-MM-DD or ISO-8601 string" })
  .transform((v, ctx) => {
    const d = normalizeDateInput(v);
    if (!d) {
      ctx.addIssue({ code: "custom", message: "Invalid date" });
      return z.NEVER;
    }
    return d;
  });
