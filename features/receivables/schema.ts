import { z } from "zod";

export const receivableInputSchema = z
  .object({
    type: z.enum(["loan", "deposit", "reimbursement", "advance", "other"]),
    counterparty: z.string().trim().min(1, "Required").max(80),
    purpose: z.string().trim().max(140).nullable(),
    principalPaise: z.number().int().positive("Enter a positive amount"),
    currency: z.string().length(3),
    dateOut: z.date(),
    expectedReturnDate: z.date().nullable(),
    note: z.string().trim().max(280).nullable(),
    /** Absent (older clients, the API) means off. */
    countsInFreeCash: z.boolean().optional(),
  })
  .refine(
    (d) =>
      !d.expectedReturnDate ||
      d.expectedReturnDate.getTime() >= d.dateOut.getTime(),
    {
      message: "Expected return must be on or after the date out",
      path: ["expectedReturnDate"],
    },
  );

export type ReceivableInput = z.infer<typeof receivableInputSchema>;

export const recoveryInputSchema = z.object({
  amountPaise: z.number().int().positive("Enter a positive amount"),
  recoveredDate: z.date(),
  toSavings: z.boolean(),
  /** Target named savings goal when sweeping; null = unallocated. */
  savingsGoalId: z.string().nullable().optional(),
  note: z.string().trim().max(280).nullable(),
  /** Optional client idempotency key (e.g. crypto.randomUUID() per submit). */
  requestId: z
    .string()
    .regex(/^[A-Za-z0-9_-]{8,64}$/, "Invalid request id")
    .nullable()
    .optional(),
});

export type RecoveryInput = z.infer<typeof recoveryInputSchema>;
