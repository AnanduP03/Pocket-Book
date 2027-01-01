import { listCategories } from "@/db/repositories/categories";
import { getSettings } from "@/db/repositories/settings";
import { listVariableForImport, recentVariableNotes } from "@/db/repositories/variable";
import {
  alreadyLogged,
  amountQuestion,
  categoryChoices,
  startingAmount,
  readPaidScreen,
  suggestCategory,
} from "@/features/variable/lib/paid-screen";
import { readJsonBody } from "@/lib/api/body";
import { notAllowedHandler, withApi } from "@/lib/api/handler";
import { apiError, apiOk, apiValidationError } from "@/lib/api/response";
import { MAX_BODY_BYTES, logReadBody } from "@/lib/api/schemas";
import { todayInTimeZone } from "@/lib/format/date";

/**
 * POST /api/v1/log/read → log:write. First half of the iPhone Shortcut: the
 * text of a "paid" screen in, everything its prompts need out. Saves nothing,
 * and never logs the text (it holds names and UPI IDs).
 */

export const POST = withApi("log", async (request, { userId }) => {
  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (!body.ok) return apiError(body.code, body.message);
  const parsed = logReadBody.safeParse(body.value);
  if (!parsed.success) return apiValidationError(parsed.error);

  const [settings, categories, history] = await Promise.all([
    getSettings(userId),
    listCategories(userId, { type: "Variable" }),
    recentVariableNotes(userId),
  ]);
  const today = todayInTimeZone(settings.timeZone);
  const screen = readPaidScreen(parsed.data.text, today);

  const day = new Date(`${screen.date}T00:00:00Z`);
  const existing =
    screen.amountPaise === null ? [] : await listVariableForImport(userId, day, day);
  const logged = alreadyLogged(
    screen,
    existing.map((e) => ({ ...e, date: e.date.toISOString().slice(0, 10) })),
  );

  const suggestedId = suggestCategory(screen.payee, history, new Set(categories.map((c) => c.id)));
  return apiOk({
    question: amountQuestion(screen, today, logged),
    amount: startingAmount(screen.amountPaise),
    payee: screen.payee ?? "",
    date: screen.date,
    categories: categoryChoices(categories, suggestedId, history),
    suggested: categories.find((c) => c.id === suggestedId)?.name ?? null,
    alreadyLogged: logged,
  });
});

const notAllowed = notAllowedHandler("/api/v1/log/read");
export { notAllowed as GET, notAllowed as PUT, notAllowed as PATCH, notAllowed as DELETE };
