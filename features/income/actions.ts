"use server";

import {
  amountChangeSchema,
  oneOffActionSchema,
  sourceDetailsSchema,
  sourceInputSchema,
  sourcePaymentSchema,
} from "./schema";
import {
  createIncomeSource,
  createOneOff,
  deleteIncomeReceipt,
  deleteIncomeSource,
  getIncomeSource,
  setIncomeAmounts,
  setIncomeEnd,
  updateIncomeSourceDetails,
  updateOneOff,
  upsertSourceReceipt,
  type PlainIncomeReceipt,
  type PlainIncomeSource,
} from "@/db/repositories/income";
import { updateSettings } from "@/db/repositories/settings";
import { loadIncomeOverview, type IncomeOverview } from "./server/overview";
import { requireUser } from "@/lib/auth/server";
import { refreshDashboard } from "@/lib/revalidate";
import {
  fail,
  fromUnknown,
  fromValidation,
  isObjectId,
  ok,
  type ActionResult,
} from "@/lib/action-result";

export type { ActionResult } from "@/lib/action-result";
export type { IncomeOverview } from "./server/overview";

export async function fetchIncomeOverview(): Promise<IncomeOverview> {
  const user = await requireUser();
  return loadIncomeOverview(user.id);
}

async function run<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    const res = await fn();
    if (res.ok) refreshDashboard();
    return res;
  } catch (err) {
    return fromUnknown(err);
  }
}

/* ───────── Sources ───────── */

export async function createIncomeSourceAction(raw: unknown): Promise<ActionResult<PlainIncomeSource>> {
  const user = await requireUser();
  const parsed = sourceInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  return run(async () => ok(await createIncomeSource(user.id, parsed.data)));
}

export async function updateIncomeSourceAction(
  id: string,
  raw: unknown,
): Promise<ActionResult<PlainIncomeSource>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Income not found");
  const parsed = sourceDetailsSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  return run(async () => {
    const s = await updateIncomeSourceDetails(user.id, id, parsed.data);
    return s ? ok(s) : fail("NOT_FOUND", "Income not found");
  });
}

/**
 * New amount from a month on. Months before it keep their amount; a step
 * already starting that month is replaced. Later steps stay.
 */
export async function changeIncomeAmountAction(
  id: string,
  raw: unknown,
): Promise<ActionResult<PlainIncomeSource>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Income not found");
  const parsed = amountChangeSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  return run(async () => {
    const s = await getIncomeSource(user.id, id);
    if (!s) return fail("NOT_FOUND", "Income not found");
    const amounts = s.amounts.filter((a) => a.fromPeriod !== parsed.data.fromPeriod);
    amounts.push({ fromPeriod: parsed.data.fromPeriod, amountPaise: parsed.data.amountPaise });
    amounts.sort((a, b) => (a.fromPeriod < b.fromPeriod ? -1 : 1));
    const saved = await setIncomeAmounts(user.id, id, amounts);
    return saved ? ok(saved) : fail("NOT_FOUND", "Income not found");
  });
}

/** Remove one amount change (a correction). The months it covered fall back to the change before it. */
export async function removeIncomeAmountAction(
  id: string,
  fromPeriod: string,
): Promise<ActionResult<PlainIncomeSource>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Income not found");
  return run(async () => {
    const s = await getIncomeSource(user.id, id);
    if (!s) return fail("NOT_FOUND", "Income not found");
    const amounts = s.amounts.filter((a) => a.fromPeriod !== fromPeriod);
    if (amounts.length === s.amounts.length) return fail("NOT_FOUND", "That amount change is gone");
    if (amounts.length === 0) return fail("VALIDATION", "An income needs at least one amount");
    const saved = await setIncomeAmounts(user.id, id, amounts);
    return saved ? ok(saved) : fail("NOT_FOUND", "Income not found");
  });
}

/** Stop after a month (null resumes it). Months up to and including it are unchanged. */
export async function stopIncomeSourceAction(
  id: string,
  endPeriod: string | null,
): Promise<ActionResult<PlainIncomeSource>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Income not found");
  if (endPeriod !== null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(endPeriod)) {
    return fail("VALIDATION", "Pick a month", "endPeriod");
  }
  return run(async () => {
    const s = await setIncomeEnd(user.id, id, endPeriod);
    return s ? ok(s) : fail("NOT_FOUND", "Income not found");
  });
}

export async function deleteIncomeSourceAction(id: string): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Income not found");
  return run(async () =>
    (await deleteIncomeSource(user.id, id)) ? ok({ id }) : fail("NOT_FOUND", "Income not found"),
  );
}

/* ───────── Payments for a source ───────── */

export async function recordSourcePaymentAction(raw: unknown): Promise<ActionResult<PlainIncomeReceipt>> {
  const user = await requireUser();
  const parsed = sourcePaymentSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  const { sourceId, period, ...rest } = parsed.data;
  if (!isObjectId(sourceId)) return fail("NOT_FOUND", "Income not found");
  return run(async () => {
    const s = await getIncomeSource(user.id, sourceId);
    if (!s) return fail("NOT_FOUND", "Income not found");
    return ok(await upsertSourceReceipt(user.id, sourceId, period, rest));
  });
}

/** Delete a recorded payment or one-off. */
export async function deleteIncomeReceiptAction(id: string): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Entry not found");
  return run(async () =>
    (await deleteIncomeReceipt(user.id, id)) ? ok({ id }) : fail("NOT_FOUND", "Entry not found"),
  );
}

/* ───────── One-offs ───────── */

export async function createOneOffAction(raw: unknown): Promise<ActionResult<PlainIncomeReceipt>> {
  const user = await requireUser();
  const parsed = oneOffActionSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  return run(async () =>
    ok(await createOneOff(user.id, { ...parsed.data, requestId: parsed.data.requestId ?? null })),
  );
}

export async function updateOneOffAction(id: string, raw: unknown): Promise<ActionResult<PlainIncomeReceipt>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Entry not found");
  const parsed = oneOffActionSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  return run(async () => {
    const r = await updateOneOff(user.id, id, parsed.data);
    return r ? ok(r) : fail("NOT_FOUND", "Entry not found");
  });
}

/* ───────── Preference ───────── */

export async function setCountExpectedIncomeAction(on: boolean): Promise<ActionResult<{ on: boolean }>> {
  const user = await requireUser();
  if (typeof on !== "boolean") return fail("VALIDATION", "Invalid value");
  return run(async () => {
    await updateSettings(user.id, { countExpectedIncome: on });
    return ok({ on });
  });
}
