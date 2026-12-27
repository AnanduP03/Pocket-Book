import "server-only";
import { listCards } from "@/db/repositories/cards";
import { listCategories, type PlainCategory } from "@/db/repositories/categories";
import { listFixed } from "@/db/repositories/fixed";
import { listGroupEntries, listGroups, type GroupEntry, type PlainGroup } from "@/db/repositories/groups";
import { getSettings } from "@/db/repositories/settings";
import { todayInTimeZone } from "@/lib/format/date";
import { buildGroupDetail, groupPhase, type GroupDetail, type GroupPhase } from "./lib/detail";

type Money = { currency: string; locale: string; today: Date };

export type GroupRow = {
  group: PlainGroup;
  phase: GroupPhase;
  totalPaise: number;
  count: number;
  perDayPaise: number | null;
  /** Day of its newest expense or payment. */
  lastUsed: Date | null;
};

const ORDER: GroupPhase[] = ["running", "upcoming", "open", "past", "finished"];

/** Every group with its total, the ones in use first. */
export async function fetchGroups(userId: string): Promise<Money & { rows: GroupRow[] }> {
  const [settings, groups, entries] = await Promise.all([
    getSettings(userId),
    listGroups(userId),
    listGroupEntries(userId),
  ]);
  const today = todayInTimeZone(settings.timeZone);
  const byGroup = new Map<string, GroupEntry[]>();
  for (const e of entries) {
    const list = byGroup.get(e.groupId);
    if (list) list.push(e);
    else byGroup.set(e.groupId, [e]);
  }
  const rows = groups.map((group) => {
    const own = byGroup.get(group.id) ?? [];
    const d = buildGroupDetail(own, group, today);
    return {
      group,
      phase: groupPhase(group, today),
      totalPaise: d.totalPaise,
      count: d.count,
      perDayPaise: d.trip?.perDayPaise ?? null,
      lastUsed: own[0]?.date ?? null,
    };
  });
  rows.sort((a, b) => ORDER.indexOf(a.phase) - ORDER.indexOf(b.phase));
  return { currency: settings.defaultCurrency, locale: settings.locale, today, rows };
}

export type GroupPageData = Money & {
  timeZone: string;
  group: PlainGroup;
  phase: GroupPhase;
  detail: GroupDetail;
  entries: GroupEntry[];
  categories: PlainCategory[];
  cardNames: Record<string, string>;
  /** Bills whose payments count here from now on. */
  billNames: string[];
};

export async function fetchGroup(userId: string, id: string): Promise<GroupPageData | null> {
  const group = (await listGroups(userId)).find((g) => g.id === id);
  if (!group) return null;
  const [settings, entries, categories, cards, bills] = await Promise.all([
    getSettings(userId),
    listGroupEntries(userId, id),
    listCategories(userId),
    listCards(userId, { includeArchived: true }),
    listFixed(userId),
  ]);
  const today = todayInTimeZone(settings.timeZone);
  return {
    currency: settings.defaultCurrency,
    locale: settings.locale,
    today,
    timeZone: settings.timeZone,
    group,
    phase: groupPhase(group, today),
    detail: buildGroupDetail(entries, group, today),
    entries,
    categories,
    cardNames: Object.fromEntries(cards.map((c) => [c.id, c.name])),
    billNames: bills.filter((b) => b.groupId === id).map((b) => b.name),
  };
}
