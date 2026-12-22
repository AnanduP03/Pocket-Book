import { z } from "zod";
import { calendarDateSchema } from "@/features/shared/date-schema";

const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Pick a month");
const note = z.string().trim().max(280).nullable();
const amount = z.number().int().positive("Enter an amount above zero");

export const ONE_OFF_KIND_VALUES = ["bonus", "freelance", "interest", "gift", "refund", "other"] as const;

const paydayFields = {
  paydayKind: z.enum(["day", "working_day", "last_working_day"]),
  paydayDay: z.number().int().min(1).max(31).nullable(),
  weekendShift: z.enum(["none", "before", "after"]).default("none"),
  paidFor: z.enum(["same", "previous", "next"]),
};

type PaydayShape = { paydayKind: string; paydayDay: number | null };
const needsDay = (v: PaydayShape) => v.paydayKind === "last_working_day" || v.paydayDay !== null;
const workingDayInRange = (v: PaydayShape) =>
  v.paydayKind !== "working_day" || (v.paydayDay !== null && v.paydayDay <= 23);

/** A new regular income. */
export const sourceInputSchema = z
  .object({
    name: z.string().trim().min(1, "Give it a name").max(60),
    amountPaise: amount,
    fromPeriod: period,
    ...paydayFields,
    note,
  })
  .refine(needsDay, { message: "Pick a payday", path: ["paydayDay"] })
  .refine(workingDayInRange, { message: "Pick a working day from 1 to 23", path: ["paydayDay"] });
export type SourceInput = z.infer<typeof sourceInputSchema>;

/** Name, payday and note of an existing source. */
export const sourceDetailsSchema = z
  .object({
    name: z.string().trim().min(1, "Give it a name").max(60),
    ...paydayFields,
    note,
  })
  .refine(needsDay, { message: "Pick a payday", path: ["paydayDay"] })
  .refine(workingDayInRange, { message: "Pick a working day from 1 to 23", path: ["paydayDay"] });
export type SourceDetailsInput = z.infer<typeof sourceDetailsSchema>;

/** A new amount from a given month on. */
export const amountChangeSchema = z.object({ amountPaise: amount, fromPeriod: period });
export type AmountChangeInput = z.infer<typeof amountChangeSchema>;

/** What a source paid for one month. */
export const sourcePaymentSchema = z
  .object({
    sourceId: z.string().min(1),
    period,
    status: z.enum(["received", "skipped"]),
    amountPaise: z.number().int().min(0),
    receivedDate: calendarDateSchema.nullable(),
    note,
  })
  .refine((v) => v.status === "skipped" || v.amountPaise > 0, {
    message: "Enter an amount above zero",
    path: ["amountPaise"],
  })
  .refine((v) => v.status === "skipped" || v.receivedDate !== null, {
    message: "Pick the day it arrived",
    path: ["receivedDate"],
  });

/** Form-side one-off (react-hook-form keeps Date values). */
export const oneOffInputSchema = z.object({
  kind: z.enum(ONE_OFF_KIND_VALUES),
  amountPaise: amount,
  receivedDate: z.date(),
  note,
});
export type OneOffInput = z.infer<typeof oneOffInputSchema>;

export const oneOffActionSchema = oneOffInputSchema.extend({
  receivedDate: calendarDateSchema,
  // "rec:" keys belong to Owed-to-you repayments.
  requestId: z
    .string()
    .max(64)
    .refine((v) => !v.startsWith("rec:"), "Invalid request id")
    .nullable()
    .optional(),
});
