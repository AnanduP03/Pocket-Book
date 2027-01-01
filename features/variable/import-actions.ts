"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import {
  insertImportedVariables,
  listVariableForImport,
  recentVariableNotes,
} from "@/db/repositories/variable";
import { ownGroupOrNull } from "@/db/repositories/groups";
import { getSettings } from "@/db/repositories/settings";
import { requireUser } from "@/lib/auth/server";
import { refreshDashboard } from "@/lib/revalidate";
import { fromUnknown, fromValidation, isObjectId, ok, type ActionResult } from "@/lib/action-result";
import { checkCategory } from "@/features/shared/server/category-guard";
import { calendarDateSchema } from "@/features/shared/date-schema";
import { historyText } from "./lib/paid-screen";
import { objectIdSchema } from "./schema";

/** Screenshots cover weeks; refuse silly ranges instead of scanning years. */
const MAX_RANGE_DAYS = 400;
const MAX_IMPORT_ROWS = 200;

export type ImportContext = {
  existing: {
    id: string;
    date: string;
    amountPaise: number;
    note: string | null;
    categoryId: string;
    clientId: string | null;
  }[];
  history: { note: string; categoryId: string }[];
};

const rangeSchema = z.object({
  start: calendarDateSchema,
  end: calendarDateSchema,
});

/** Existing expenses around the screenshots' dates, plus notes for category hints. */
export async function fetchImportContext(
  raw: unknown,
): Promise<ActionResult<ImportContext>> {
  const user = await requireUser();
  const parsed = rangeSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    const day = 86_400_000;
    let start = new Date(parsed.data.start.getTime() - day);
    const end = new Date(parsed.data.end.getTime() + day);
    if (end.getTime() - start.getTime() > MAX_RANGE_DAYS * day) {
      start = new Date(end.getTime() - MAX_RANGE_DAYS * day);
    }
    const [existing, history] = await Promise.all([
      listVariableForImport(user.id, start, end),
      recentVariableNotes(user.id),
    ]);
    return ok({
      existing: existing.map((e) => ({
        ...e,
        date: e.date.toISOString().slice(0, 10),
      })),
      history: history.map(historyText),
    });
  } catch (err) {
    return fromUnknown(err);
  }
}

const importSchema = z
  .array(
    z.object({
      clientId: z.string().regex(/^imp:[0-9a-f]{16}$/, "Invalid import id"),
      date: calendarDateSchema,
      amountPaise: z.number().int().positive().max(1e11),
      categoryId: objectIdSchema,
      note: z.string().trim().max(280).nullable(),
    }),
  )
  .min(1, "Pick at least one payment")
  .max(MAX_IMPORT_ROWS, `Import at most ${MAX_IMPORT_ROWS} at a time`);

export async function importVariableAction(
  raw: unknown,
  /** Every imported payment goes in this group. */
  inGroup: string | null = null,
): Promise<ActionResult<{ added: number; skipped: number }>> {
  const user = await requireUser();
  const parsed = importSchema.safeParse(raw);
  if (!parsed.success) return fromValidation(parsed.error);
  try {
    for (const categoryId of new Set(parsed.data.map((r) => r.categoryId))) {
      const bad = await checkCategory(user.id, categoryId, "Variable");
      if (bad) return bad;
    }
    const [settings, groupId] = await Promise.all([
      getSettings(user.id),
      ownGroupOrNull(user.id, isObjectId(inGroup) ? inGroup : null),
    ]);
    const result = await insertImportedVariables(
      user.id,
      parsed.data.map((r) => ({
        ...r,
        note: r.note && r.note.length > 0 ? r.note : null,
        currency: settings.defaultCurrency,
        groupId,
      })),
    );
    if (result.added > 0) {
      refreshDashboard();
      revalidatePath("/variable");
    }
    return ok(result);
  } catch (err) {
    return fromUnknown(err);
  }
}
