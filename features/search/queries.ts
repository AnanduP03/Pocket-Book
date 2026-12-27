import "server-only";
import { listBudgets } from "@/db/repositories/budgets";
import { listCategories } from "@/db/repositories/categories";
import { listFixed } from "@/db/repositories/fixed";
import { listReceivables } from "@/db/repositories/receivables";
import { listGroups } from "@/db/repositories/groups";
import { getSettings } from "@/db/repositories/settings";
import { listVariable } from "@/db/repositories/variable";
import { frequencyLabel } from "@/features/fixed/lib/frequency";
import { formatCurrency } from "@/lib/format/money";
import { matchScore, parseAmountQuery, topMatches } from "./lib/match";
import type { SearchGroup, SearchItem, SearchResults } from "./types";

const PER_GROUP = 5;
const MAX_QUERY = 80;

const iso = (d: Date) => new Date(d).toISOString().slice(0, 10);

/**
 * Search one user's records. Every read is scoped by `userId` (the route
 * passes the session user). Only small per-user collections are scanned
 * in memory (bills, categories, receivables, goals); spends use the
 * indexed note search plus an exact-amount match, capped.
 */
export async function searchAll(userId: string, raw: string): Promise<SearchResults> {
  const q = raw.trim().slice(0, MAX_QUERY);
  if (q.length < 2 && parseAmountQuery(q) === null) return { query: q, groups: [] };
  const amount = parseAmountQuery(q);

  const [settings, categories, bills, receivables, budgets, groupList, byNote, byAmount] = await Promise.all([
    getSettings(userId),
    listCategories(userId),
    listFixed(userId),
    listReceivables(userId),
    listBudgets(userId),
    listGroups(userId),
    listVariable(userId, { text: q, limit: PER_GROUP }),
    amount !== null
      ? listVariable(userId, { minAmountPaise: amount, maxAmountPaise: amount, limit: PER_GROUP })
      : Promise.resolve([]),
  ]);
  const money = (p: number) => formatCurrency(p, settings.defaultCurrency, settings.locale);
  const date = (d: Date) =>
    new Intl.DateTimeFormat(settings.locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(d));
  const catName = new Map(categories.map((c) => [c.id, c.name] as const));

  // Spends: note matches, amount matches, and spends in a matching category.
  const seen = new Set<string>();
  const spends: SearchItem[] = [];
  for (const v of [...byAmount, ...byNote]) {
    if (seen.has(v.id) || spends.length >= PER_GROUP) continue;
    seen.add(v.id);
    spends.push({
      id: v.id,
      kind: "spend",
      title: v.note || catName.get(v.categoryId) || "Expense",
      subtitle: `${date(v.date)} · ${catName.get(v.categoryId) ?? "Category"}`,
      amount: money(v.amountPaise),
      // That day on Spending, narrowed by the note when the note matched.
      href: `/variable?start=${iso(v.date)}&end=${iso(v.date)}${v.note && matchScore(v.note, q) > 0 ? `&q=${encodeURIComponent(q)}` : ""}`,
    });
  }

  const billItems: SearchItem[] = topMatches(bills, q, (b) => [b.name, b.note], PER_GROUP).map((b) => ({
    id: b.id,
    kind: "bill",
    title: b.name,
    subtitle: `${frequencyLabel(b.intervalUnit, b.intervalValue)} · ${catName.get(b.categoryId) ?? "Bill"}${b.isActive ? "" : " · paused"}`,
    amount: money(b.amountPaise),
    href: `/fixed?q=${encodeURIComponent(b.name)}`,
  }));

  const matchedCats = topMatches(categories, q, (c) => [c.name], PER_GROUP);
  const catItems: SearchItem[] = matchedCats.map((c) => ({
    id: c.id,
    kind: "category",
    title: c.name,
    subtitle: c.type === "Fixed" ? "Bills category" : "Spending category",
    href: c.type === "Fixed" ? `/fixed?cat=${c.id}` : `/variable?cat=${c.id}`,
  }));

  const budgeted = new Set(budgets.filter((b) => b.amountPaise > 0).map((b) => b.categoryId));
  const budgetItems: SearchItem[] = matchedCats
    .filter((c) => budgeted.has(c.id))
    .map((c) => ({ id: `budget-${c.id}`, kind: "budget", title: `${c.name} budget`, subtitle: "Budgets", href: "/budgets" }));

  const owed: SearchItem[] = topMatches(receivables, q, (r) => [r.counterparty, r.purpose, r.note], PER_GROUP).map((r) => ({
    id: r.id,
    kind: "owed",
    title: r.counterparty,
    subtitle: [r.purpose, `since ${date(r.dateOut)}`, r.writtenOff ? "written off" : null].filter(Boolean).join(" · "),
    amount: money(r.principalPaise),
    href: "/receivables",
  }));

  const goals: SearchItem[] = topMatches(settings.savingsGoals, q, (g) => [g.name], PER_GROUP).map((g) => ({
    id: g.id,
    kind: "goal",
    title: g.name,
    subtitle: "Savings goal",
    amount: g.amountPaise ? money(g.amountPaise) : undefined,
    href: `/savings/goals/${g.id}`,
  }));

  const groupItems: SearchItem[] = topMatches(groupList, q, (g) => [g.name], PER_GROUP).map((g) => ({
    id: g.id,
    kind: "group",
    title: g.name,
    subtitle: g.finished ? "Group, finished" : "Group",
    href: `/groups/${g.id}`,
  }));

  const groups: SearchGroup[] = [
    { kind: "spend" as const, label: "Spending", items: spends },
    { kind: "group" as const, label: "Groups", items: groupItems },
    { kind: "bill" as const, label: "Bills", items: billItems },
    { kind: "category" as const, label: "Categories", items: catItems },
    { kind: "budget" as const, label: "Budgets", items: budgetItems },
    { kind: "owed" as const, label: "Owed to you", items: owed },
    { kind: "goal" as const, label: "Savings goals", items: goals },
  ].filter((g) => g.items.length > 0);
  return { query: q, groups };
}
