import "server-only";
import { listApiTokens } from "@/db/repositories/api-tokens";
import { listFixedShared } from "@/db/repositories/fixed";
import { getSettings } from "@/db/repositories/settings";
import { fetchBudgets } from "@/features/budgets/queries";
import { fetchUnusualSpends } from "@/features/dashboard/insights-queries";
import { upcomingBills } from "@/features/dashboard/lib/upcoming-bills";
import { cycleBoundsAt, deriveStatus, ruleOf } from "@/features/fixed/lib/billing";
import { requireUser } from "@/lib/auth/server";
import { todayInTimeZone } from "@/lib/format/date";
import { formatCurrency } from "@/lib/format/money";
import { buildNotifications, type AppNotification } from "./lib/build";
import { awaitingAmount } from "@/features/cards/lib/statement";
import { fetchCards } from "@/features/cards/queries";

/**
 * The signed-in user's notifications right now. Reuses the request-cached
 * loaders Home already ran, so on Home this adds little work.
 */
export async function fetchNotifications(userId?: string): Promise<AppNotification[]> {
  // `userId` only from trusted server code (the push job); pages omit it.
  const user = { id: userId ?? (await requireUser()).id };
  const settings = await getSettings(user.id);
  const prefs = settings.notifications;
  const today = todayInTimeZone(settings.timeZone);
  const wantBills = prefs.billDaysBefore > 0;

  const [bills, budgets, unusual, cards, tokens] = await Promise.all([
    wantBills ? listFixedShared(user.id) : Promise.resolve([]),
    prefs.budgets ? fetchBudgets(user.id) : Promise.resolve(null),
    prefs.unusual ? fetchUnusualSpends(user.id) : Promise.resolve([]),
    wantBills ? fetchCards(user.id) : Promise.resolve(null),
    listApiTokens(user.id),
  ]);

  const fixed = bills.filter((f) => f.isActive);
  const dueNow = fixed.flatMap((f) => {
    const status = deriveStatus(ruleOf(f), f.lastPaidDate ? new Date(f.lastPaidDate) : null, today, f.isActive, f.skippedCycles ?? null);
    const cycle = status === "overdue" ? cycleBoundsAt(ruleOf(f), today) : null;
    return cycle ? [{ id: f.id, name: f.name, amountPaise: f.amountPaise, dueDate: cycle.start.toISOString() }] : [];
  });
  const autoDebit = new Set(fixed.filter((f) => f.isAutoDebit).map((f) => f.id));
  const upcoming = wantBills
    ? upcomingBills(fixed, today, { limit: 10, horizonDays: prefs.billDaysBefore }).map((b) => ({
        ...b,
        autoDebit: autoDebit.has(b.id),
      }))
    : [];
  const names = new Map((budgets?.categories ?? []).map((c) => [c.id, c.name] as const));

  return buildNotifications({
    prefs,
    dueNow,
    upcoming,
    budgets: (budgets?.rows ?? []).map((r) => ({
      categoryId: r.categoryId,
      name: names.get(r.categoryId) ?? "A category",
      state: r.status.state,
      remainingPaise: r.status.remainingPaise,
      period: r.status.period,
    })),
    unusual: unusual.map((i) => ({ id: i.id, title: i.title, why: i.why })),
    cardStatements: (cards?.cards ?? []).flatMap((v) =>
      v.statements
        .filter(
          (s) =>
            s.status === "due" ||
            s.status === "overdue" ||
            (!v.card.archived && s === awaitingAmount(v.statements)),
        )
        .map((s) => ({
          cardId: v.card.id,
          name: v.card.name,
          closesOn: s.closesOn.toISOString(),
          amountPaise: s.status === "unknown" ? null : s.totalPaise,
          daysToDue: s.daysToDue,
        })),
    ),
    tokens: tokens.flatMap((t) =>
      t.expiresAt
        ? [{ id: t.id, name: t.name, daysLeft: Math.floor((t.expiresAt.getTime() - Date.now()) / 86_400_000) }]
        : [],
    ),
    monthKey: `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}`,
    format: (p) => formatCurrency(p, settings.defaultCurrency, settings.locale),
  });
}
