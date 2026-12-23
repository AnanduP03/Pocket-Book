"use server";

import { revalidatePath } from "next/cache";
import {
  createCard,
  listCards,
  markStatementPaid,
  setBillAmount,
  unmarkStatementPaid,
  updateCard,
  type PlainCard,
  type PlainCardPayment,
} from "@/db/repositories/cards";
import { getSettings } from "@/db/repositories/settings";
import { fail, fromUnknown, fromValidation, isObjectId, ok, type ActionResult } from "@/lib/action-result";
import { requireUser } from "@/lib/auth/server";
import { todayInTimeZone } from "@/lib/format/date";
import { refreshDashboard } from "@/lib/revalidate";
import { closingDate } from "./lib/statement";
import { billAmountSchema, cardInputSchema, markPaidSchema, statementRefSchema } from "./schema";

const MAX_CARDS = 12;

function refresh() {
  refreshDashboard();
  revalidatePath("/cards");
}

export async function createCardAction(raw: unknown): Promise<ActionResult<PlainCard>> {
  const user = await requireUser();
  const parsed = cardInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const existing = await listCards(user.id);
    if (existing.length >= MAX_CARDS) return fail("LIMIT", `You can add up to ${MAX_CARDS} cards.`);
    const created = await createCard(user.id, parsed.data);
    refresh();
    return ok(created);
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function updateCardAction(id: string, raw: unknown): Promise<ActionResult<PlainCard>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Card not found");
  const parsed = cardInputSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const updated = await updateCard(user.id, id, parsed.data);
    if (!updated) return fail("NOT_FOUND", "Card not found");
    refresh();
    return ok(updated);
  } catch (err) {
    return fromUnknown(err);
  }
}

/**
 * Remove a card from use. It's archived, not deleted: expenses and bills
 * paid with it keep that label, and its old statements stay paid.
 */
export async function archiveCardAction(id: string): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  if (!isObjectId(id)) return fail("NOT_FOUND", "Card not found");
  try {
    const updated = await updateCard(user.id, id, { archived: true });
    if (!updated) return fail("NOT_FOUND", "Card not found");
    refresh();
    return ok({ id });
  } catch (err) {
    return fromUnknown(err);
  }
}

/** Today, once `closesOn` is confirmed as a closed statement of the user's card. */
async function closedStatement(userId: string, cardId: string, closesOn: Date): Promise<ActionResult<{ today: Date }>> {
  const cards = await listCards(userId, { includeArchived: true });
  const card = cards.find((c) => c.id === cardId);
  if (!card) return fail("NOT_FOUND", "Card not found");
  const real = closingDate(card.statementDay, closesOn.getUTCFullYear(), closesOn.getUTCMonth());
  if (real.getTime() !== closesOn.getTime()) return fail("INVALID", "That isn't one of this card's statements");
  const today = todayInTimeZone((await getSettings(userId)).timeZone);
  if (closesOn.getTime() >= today.getTime()) return fail("INVALID", "This statement hasn't closed yet");
  return ok({ today });
}

/**
 * Save what the bank's bill says. It replaces the logged total for this
 * statement (what's owed, reminders); it never adds to spending.
 */
export async function setBillAmountAction(raw: unknown): Promise<ActionResult<{ cardId: string }>> {
  const user = await requireUser();
  const parsed = billAmountSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  const { cardId, closesOn, billedPaise } = parsed.data;
  try {
    const found = await closedStatement(user.id, cardId, closesOn);
    if (!found.ok) return found;
    await setBillAmount(user.id, cardId, closesOn, billedPaise);
    refresh();
    return ok({ cardId });
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function markStatementPaidAction(raw: unknown): Promise<ActionResult<PlainCardPayment>> {
  const user = await requireUser();
  const parsed = markPaidSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  const { cardId, closesOn, amountPaise, paidOn } = parsed.data;
  try {
    const found = await closedStatement(user.id, cardId, closesOn);
    if (!found.ok) return found;
    if (paidOn.getTime() > found.data.today.getTime()) return fail("INVALID", "Pick today or an earlier day", "paidOn");
    const saved = await markStatementPaid(user.id, cardId, closesOn, { amountPaise, paidOn });
    refresh();
    return ok(saved);
  } catch (err) {
    return fromUnknown(err);
  }
}

export async function unmarkStatementPaidAction(raw: unknown): Promise<ActionResult<{ cardId: string }>> {
  const user = await requireUser();
  const parsed = statementRefSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const removed = await unmarkStatementPaid(user.id, parsed.data.cardId, parsed.data.closesOn);
    if (!removed) return fail("NOT_FOUND", "That statement isn't marked paid");
    refresh();
    return ok({ cardId: parsed.data.cardId });
  } catch (err) {
    return fromUnknown(err);
  }
}
