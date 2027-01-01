import { listCategories } from "@/db/repositories/categories";
import { listGroups } from "@/db/repositories/groups";
import { getSettings } from "@/db/repositories/settings";
import { createVariable } from "@/db/repositories/variable";
import { groupForDay } from "@/features/groups/lib/options";
import { categoryByName } from "@/features/variable/lib/paid-screen";
import { readJsonBody } from "@/lib/api/body";
import { notAllowedHandler, withApi } from "@/lib/api/handler";
import { apiError, apiOk, apiValidationError, toApiDate } from "@/lib/api/response";
import { MAX_BODY_BYTES, logBody } from "@/lib/api/schemas";
import { todayInTimeZone } from "@/lib/format/date";
import { formatCurrency } from "@/lib/format/money";
import { refreshDashboard } from "@/lib/revalidate";

/**
 * POST /api/v1/log → log:write. Second half of the iPhone Shortcut: log an
 * expense by rupees and category name. Joins the trip running that day, as
 * Quick log does.
 */

export const POST = withApi("log", async (request, { userId }) => {
  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (!body.ok) return apiError(body.code, body.message);
  const parsed = logBody.safeParse(body.value);
  if (!parsed.success) return apiValidationError(parsed.error);
  const input = parsed.data;

  const [settings, categories, groups] = await Promise.all([
    getSettings(userId),
    listCategories(userId, { type: "Variable" }),
    listGroups(userId),
  ]);
  const category = categoryByName(categories, input.category);
  if (!category) {
    return apiError("VALIDATION", `category: you have no spending category called "${input.category}"`, {
      field: "category",
    });
  }
  const today = todayInTimeZone(settings.timeZone);
  const date = input.date ?? today;
  if (date.getTime() > today.getTime()) {
    return apiError("VALIDATION", "date: can't be after today", { field: "date" });
  }
  const groupId = groupForDay(groups, date);

  const item = await createVariable(userId, {
    amountPaise: input.amount,
    categoryId: category.id,
    date,
    currency: settings.defaultCurrency,
    // No label typed: the payee names it, as screenshot import does.
    note: input.label ?? input.payee,
    payee: input.payee,
    tags: [],
    groupId,
  });
  refreshDashboard();

  const amount = formatCurrency(item.amountPaise, item.currency, settings.locale);
  const group = groups.find((g) => g.id === groupId);
  return apiOk(
    {
      id: item.id,
      message: `Logged ${amount} in ${category.name}${group ? `, ${group.name}` : ""}`,
      amountPaise: item.amountPaise,
      date: toApiDate(item.date),
      category: category.name,
      label: item.note,
      group: group?.name ?? null,
    },
    { status: 201, headers: { Location: `/api/v1/variable/${item.id}` } },
  );
});

const notAllowed = notAllowedHandler("/api/v1/log");
export { notAllowed as GET, notAllowed as PUT, notAllowed as PATCH, notAllowed as DELETE };
