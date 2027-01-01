import "server-only";
import { cache } from "react";
import mongoose from "mongoose";
import {
  VariableExpense,
  type VariableExpenseDoc,
} from "@/db/models/VariableExpense";
import { connectDb } from "@/db/client";
import { runInTransaction } from "@/db/transaction";
import {
  DEFAULT_TIME_ZONE,
  addUtcDays,
  exclusiveEndOfDay,
  startOfMonthUtc,
  startOfNextMonthUtc,
  todayInTimeZone,
} from "@/lib/format/date";
import { isObjectId } from "@/lib/action-result";
import {
  bucketBoundaries,
  type BucketUnit,
} from "@/features/variable/lib/bucket-boundaries";
import {
  encodeVariableCursor,
  type VariableCursor,
} from "@/features/variable/lib/cursor";
import { MAX_BULK_IDS } from "@/features/variable/schema";
import { groupIdsOutsideBudgets } from "@/db/repositories/groups";
import { rangeProgress, type Comparison } from "@/features/variable/lib/comparison";


/**
 * Coerce a caller-supplied id to an ObjectId, or null when it isn't a
 * 24-hex string. Keeps operator objects (`{ $ne: … }`) and other junk
 * from ever reaching a query filter.
 */
function toObjectId(id: unknown): mongoose.Types.ObjectId | null {
  return isObjectId(id) ? new mongoose.Types.ObjectId(id) : null;
}

function userObjectId(userId: string): mongoose.Types.ObjectId {
  const oid = toObjectId(String(userId));
  if (!oid) throw new Error("Invalid user id");
  return oid;
}

function cleanIds(ids: unknown): mongoose.Types.ObjectId[] {
  if (!Array.isArray(ids)) return [];
  const out: mongoose.Types.ObjectId[] = [];
  for (const id of ids.slice(0, MAX_BULK_IDS)) {
    const oid = toObjectId(id);
    if (oid) out.push(oid);
  }
  return out;
}

export type PlainVariable = {
  id: string;
  date: Date;
  amountPaise: number;
  currency: string;
  categoryId: string;
  note: string | null;
  tags: string[];
  /** Paid with this card; null = UPI, cash or bank. */
  cardId?: string | null;
  /** What it was for (features/groups); null = no group. */
  groupId?: string | null;
  /** A "Lent" entry kept in step with an Owed-to-you item: change it there. */
  linked: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type Lean = Omit<VariableExpenseDoc, "_id" | "categoryId"> & {
  _id: { toString(): string };
  categoryId: { toString(): string };
};

function toPlain(d: Lean): PlainVariable {
  return {
    id: d._id.toString(),
    date: d.date,
    amountPaise: d.amountPaise,
    currency: d.currency,
    categoryId: d.categoryId.toString(),
    note: d.note,
    tags: Array.isArray(d.tags) ? [...d.tags] : [],
    cardId: d.cardId ? d.cardId.toString() : null,
    groupId: d.groupId ? d.groupId.toString() : null,
    linked: typeof d.clientId === "string" && d.clientId.startsWith("rcv:"),
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

export type ListVariableOptions = {
  /** Inclusive lower bound (`$gte`). */
  start?: Date;
  /**
   * Inclusive calendar-day upper bound. Internally converted to the
   * half-open `$lt` next-UTC-midnight, so passing `endOfMonthUtc(...)` or a
   * 23:59:59.999 end-of-day instant both cover the whole last day.
   */
  end?: Date;
  /** Exclusive upper bound (`$lt`); wins over `end` when both are set. */
  endExclusive?: Date | undefined;
  categoryIds?: string[];
  /** Only this group's expenses, or "none": those that could go in one. */
  groupId?: string;
  /** Matches the note or a tag. */
  text?: string;
  limit?: number;
  skip?: number;
  /** Keyset cursor: only rows strictly older than (date, _id). Only
   *  meaningful with the default newest-first sort; ignored otherwise. */
  before?: VariableCursor | undefined;
  /** Inclusive amount bounds, in paise. */
  minAmountPaise?: number;
  maxAmountPaise?: number;
  sort?: VariableSort;
};

import type { VariableSort } from "@/features/variable/lib/sort";
export { VARIABLE_SORTS, type VariableSort } from "@/features/variable/lib/sort";

/** Mongo sort for a list order; `_id` breaks ties so pages are stable. */
function sortSpec(sort: VariableSort | undefined): Record<string, 1 | -1> {
  switch (sort) {
    case "date-asc":
      return { date: 1, _id: 1 };
    case "amount-desc":
      return { amountPaise: -1, date: -1, _id: -1 };
    case "amount-asc":
      return { amountPaise: 1, date: -1, _id: -1 };
    default:
      return { date: -1, _id: -1 };
  }
}

const isNewestFirst = (opts: ListVariableOptions) =>
  !opts.sort || opts.sort === "date-desc";

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isValidDate(d: unknown): d is Date {
  return d instanceof Date && !Number.isNaN(d.getTime());
}

/**
 * Builds the find/aggregate filter. Every value is coerced to a concrete
 * type (ObjectId / Date / escaped regex) so no caller-supplied object can
 * smuggle a query operator in. Ranges are half-open: `[start, endExclusive)`.
 */
function buildFilter(
  userId: string,
  opts: ListVariableOptions,
): Record<string, unknown> {
  const filter: Record<string, unknown> = { userId: userObjectId(userId) };
  const upper = isValidDate(opts.endExclusive)
    ? opts.endExclusive
    : isValidDate(opts.end)
      ? exclusiveEndOfDay(opts.end)
      : null;
  if (isValidDate(opts.start) || upper) {
    const range: Record<string, Date> = {};
    if (isValidDate(opts.start)) range.$gte = opts.start;
    if (upper) range.$lt = upper;
    filter.date = range;
  }
  if (opts.categoryIds?.length) {
    filter.categoryId = { $in: cleanIds(opts.categoryIds) };
  }
  if (opts.groupId === "none") {
    Object.assign(filter, { groupId: null }, NOT_LINKED);
  } else if (opts.groupId) {
    filter.groupId = { $in: cleanIds([opts.groupId]) };
  }
  if (typeof opts.text === "string" && opts.text.length > 0) {
    const match = { $regex: escapeRegex(opts.text.slice(0, 200)), $options: "i" };
    // $and: the keyset cursor below uses the top-level $or.
    filter.$and = [{ $or: [{ note: match }, { tags: match }] }];
  }
  const min = Number.isSafeInteger(opts.minAmountPaise) ? opts.minAmountPaise! : null;
  const max = Number.isSafeInteger(opts.maxAmountPaise) ? opts.maxAmountPaise! : null;
  if (min !== null || max !== null) {
    const range: Record<string, number> = {};
    if (min !== null) range.$gte = min;
    if (max !== null) range.$lte = max;
    filter.amountPaise = range;
  }
  if (opts.before && isValidDate(opts.before.date) && isNewestFirst(opts)) {
    const beforeId = toObjectId(opts.before.id);
    if (beforeId) {
      filter.$or = [
        { date: { $lt: opts.before.date } },
        { date: opts.before.date, _id: { $lt: beforeId } },
      ];
    }
  }
  return filter;
}

function cursorAfter(items: PlainVariable[]): string | null {
  const last = items[items.length - 1];
  return last ? encodeVariableCursor({ date: last.date, id: last.id }) : null;
}

export async function listVariable(
  userId: string,
  opts: ListVariableOptions = {},
): Promise<PlainVariable[]> {
  await connectDb();
  const docs = await VariableExpense.find(buildFilter(userId, opts))
    .sort({ date: -1, _id: -1 })
    .skip(opts.skip ?? 0)
    .limit(opts.limit ?? 200)
    .lean<Lean[]>()
    .exec();
  return docs.map(toPlain);
}

/**
 * One page plus the total match count. `total` ignores `before` (it counts
 * the whole filter) so "x of N" UIs stay stable while keyset-paging.
 * `nextCursor` is the keyset cursor for the following page, or null when
 * this page is the last one.
 */
export async function listVariableWithCount(
  userId: string,
  opts: ListVariableOptions = {},
): Promise<{
  items: PlainVariable[];
  total: number;
  nextCursor: string | null;
}> {
  await connectDb();
  const limit = Math.max(1, opts.limit ?? 20);
  const filter = buildFilter(userId, opts);
  const countFilter = buildFilter(userId, { ...opts, before: undefined });
  const keyset = Boolean(opts.before) && isNewestFirst(opts);
  const [docs, total] = await Promise.all([
    VariableExpense.find(filter)
      .sort(sortSpec(opts.sort))
      .skip(keyset ? 0 : (opts.skip ?? 0))
      .limit(limit + 1)
      .lean<Lean[]>()
      .exec(),
    VariableExpense.countDocuments(countFilter).exec(),
  ]);
  const hasMore = docs.length > limit;
  const items = docs.slice(0, limit).map(toPlain);
  // A (date, _id) cursor only means something in newest-first order.
  return {
    items,
    total,
    nextCursor: hasMore && isNewestFirst(opts) ? cursorAfter(items) : null,
  };
}

/**
 * Keyset page without a count (cheap, for the REST API / infinite lists).
 * Pass the previous response's `nextCursor` (decoded) as `before`.
 */
export async function listVariablePage(
  userId: string,
  opts: ListVariableOptions = {},
): Promise<{ items: PlainVariable[]; nextCursor: string | null }> {
  await connectDb();
  const limit = Math.max(1, Math.min(opts.limit ?? 50, 500));
  const docs = await VariableExpense.find(buildFilter(userId, opts))
    .sort({ date: -1, _id: -1 })
    .skip(opts.before ? 0 : (opts.skip ?? 0))
    .limit(limit + 1)
    .lean<Lean[]>()
    .exec();
  const hasMore = docs.length > limit;
  const items = docs.slice(0, limit).map(toPlain);
  return { items, nextCursor: hasMore ? cursorAfter(items) : null };
}

export type VariableMonthCategoryTotal = {
  year: number;
  /** 0-based month, matching Date#getUTCMonth. */
  month: number;
  categoryId: string;
  totalPaise: number;
};

/**
 * Per (month, category) variable spend for the calendar days [start, end]
 * (queried half-open: `[start, nextUtcMidnight(end))`). One indexed
 * `$group` replaces loading every expense row just to sum it in JS.
 * `$year` / `$month` evaluate in UTC, matching the app's UTC-midnight dates.
 *
 * Memoised per server request (React `cache`, keyed on the timestamps, since
 * a Date argument would never match): Insights asks for the same two-year
 * range from both the budgets and long-view sections.
 */
export function variableTotalsByMonthCategory(
  userId: string,
  start: Date,
  end: Date,
): Promise<VariableMonthCategoryTotal[]> {
  return totalsByMonthCategoryCached(userId, start.getTime(), end.getTime(), "");
}

/** The same totals as budgets see them: without the groups kept out. */
export async function budgetedTotalsByMonthCategory(
  userId: string,
  start: Date,
  end: Date,
): Promise<VariableMonthCategoryTotal[]> {
  const outside = await groupIdsOutsideBudgets(userId);
  return totalsByMonthCategoryCached(userId, start.getTime(), end.getTime(), outside.sort().join(","));
}

const totalsByMonthCategoryCached = cache(
  (userId: string, startMs: number, endMs: number, withoutGroups: string) =>
    totalsByMonthCategory(
      userId,
      new Date(startMs),
      new Date(endMs),
      withoutGroups ? withoutGroups.split(",") : [],
    ),
);

async function totalsByMonthCategory(
  userId: string,
  start: Date,
  end: Date,
  withoutGroups: string[],
): Promise<VariableMonthCategoryTotal[]> {
  await connectDb();
  const rows = await VariableExpense.aggregate<{
    _id: { y: number; m: number; c: { toString(): string } };
    total: number;
  }>([
    {
      $match: {
        userId: userObjectId(userId),
        date: { $gte: start, $lt: exclusiveEndOfDay(end) },
        ...(withoutGroups.length > 0 ? { groupId: { $nin: cleanIds(withoutGroups) } } : {}),
      },
    },
    {
      $group: {
        _id: { y: { $year: "$date" }, m: { $month: "$date" }, c: "$categoryId" },
        total: { $sum: "$amountPaise" },
      },
    },
  ]).exec();
  return rows.map((r) => ({
    year: r._id.y,
    month: r._id.m - 1,
    categoryId: r._id.c.toString(),
    totalPaise: r.total,
  }));
}

/** Every amount spent per category in [start, end], without the rows. */
export async function variableAmountsByCategory(
  userId: string,
  start: Date,
  end: Date,
  categoryIds: string[],
): Promise<Map<string, number[]>> {
  if (categoryIds.length === 0) return new Map();
  await connectDb();
  const rows = await VariableExpense.aggregate<{ _id: { toString(): string }; amounts: number[] }>([
    { $match: buildFilter(userId, { start, end, categoryIds }) },
    { $group: { _id: "$categoryId", amounts: { $push: "$amountPaise" } } },
  ]).exec();
  return new Map(rows.map((r) => [r._id.toString(), r.amounts]));
}

/**
 * Total variable spend for the calendar days [start, end] (half-open
 * internally, so an end-of-day instant or a UTC-midnight `end` both cover
 * the whole last day).
 */
export async function sumVariableInRange(
  userId: string,
  start: Date,
  end: Date,
): Promise<number> {
  await connectDb();
  const [row] = await VariableExpense.aggregate<{ total: number }>([
    {
      $match: {
        userId: userObjectId(userId),
        date: { $gte: start, $lt: exclusiveEndOfDay(end) },
      },
    },
    { $group: { _id: null, total: { $sum: "$amountPaise" } } },
  ]).exec();
  return row?.total ?? 0;
}

export async function getVariableById(
  userId: string,
  id: string,
): Promise<PlainVariable | null> {
  const oid = toObjectId(id);
  if (!oid) return null;
  await connectDb();
  const doc = await VariableExpense.findOne({
    _id: oid,
    userId: userObjectId(userId),
  })
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

export type NewVariableInput = Omit<
  PlainVariable,
  "id" | "createdAt" | "updatedAt" | "linked" | "cardId" | "groupId"
> & {
  clientId?: string | undefined;
  payee?: string | null | undefined;
  cardId?: string | null | undefined;
  groupId?: string | null | undefined;
};

export type CreateVariableResult = {
  item: PlainVariable;
  /**
   * True when `clientId` matched an existing row (retry / offline replay):
   * nothing was inserted and `item` is the original row. REST callers
   * should answer 200 instead of 201 in that case.
   */
  replayed: boolean;
};

/** Whitelist the persisted fields so no extra keys (`_id`, `userId`, …) leak in. */
function pickFields(input: Partial<NewVariableInput>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (input.date !== undefined) out.date = input.date;
  if (input.amountPaise !== undefined) out.amountPaise = input.amountPaise;
  if (input.currency !== undefined) out.currency = input.currency;
  if (input.categoryId !== undefined) {
    const cat = toObjectId(input.categoryId);
    if (!cat) throw Object.assign(new Error("Invalid categoryId"), { name: "CastError" });
    out.categoryId = cat;
  }
  if (input.note !== undefined) out.note = input.note;
  if (input.payee) out.payee = input.payee;
  if (input.tags !== undefined) out.tags = input.tags;
  if (input.cardId !== undefined) {
    if (input.cardId === null) out.cardId = null;
    else {
      const card = toObjectId(input.cardId);
      if (!card) throw Object.assign(new Error("Invalid cardId"), { name: "CastError" });
      out.cardId = card;
    }
  }
  if (input.groupId !== undefined) {
    const group = input.groupId === null ? null : toObjectId(input.groupId);
    if (input.groupId !== null && !group) {
      throw Object.assign(new Error("Invalid groupId"), { name: "CastError" });
    }
    out.groupId = group;
  }
  return out;
}

/**
 * Create with clientId idempotency, reporting whether the write was a
 * replay of an earlier request.
 */
export async function createVariableIdempotent(
  userId: string,
  input: NewVariableInput,
): Promise<CreateVariableResult> {
  await connectDb();
  const uid = userObjectId(userId);
  const cid =
    typeof input.clientId === "string" && input.clientId.length > 0
      ? input.clientId
      : undefined;
  try {
    const created = await VariableExpense.create({
      ...pickFields(input),
      ...(cid ? { clientId: cid } : {}),
      userId: uid,
    });
    return {
      item: toPlain(created.toObject() as unknown as Lean),
      replayed: false,
    };
  } catch (err) {
    // Same clientId replayed (retry / offline queue flush): hand back the
    // original row instead of inserting a duplicate.
    const isDuplicateKey =
      typeof err === "object" &&
      err !== null &&
      (err as { code?: number }).code === 11000;
    if (cid && isDuplicateKey) {
      const existing = await VariableExpense.findOne({
        userId: uid,
        clientId: cid,
      })
        .lean<Lean | null>()
        .exec();
      if (existing) return { item: toPlain(existing), replayed: true };
    }
    throw err;
  }
}

/** Backward-compatible wrapper: the created (or replayed) row only. */
export async function createVariable(
  userId: string,
  input: NewVariableInput,
): Promise<PlainVariable> {
  return (await createVariableIdempotent(userId, input)).item;
}

/**
 * "Lent" entries mirror an Owed-to-you item (clientId "rcv:<id>", written
 * by receivable-links.ts). They change only from that item, so edits and
 * deletes here skip them. $not also matches rows with no clientId.
 */
const NOT_LINKED = { clientId: { $not: /^rcv:/ } };

/** True when `id` is a "Lent" entry managed from Owed to you. */
export async function isLinkedVariable(userId: string, id: string): Promise<boolean> {
  const oid = toObjectId(id);
  if (!oid) return false;
  await connectDb();
  return Boolean(
    await VariableExpense.exists({ _id: oid, userId: userObjectId(userId), clientId: /^rcv:/ }).exec(),
  );
}

/** Editable fields only — `clientId` is create-only and never rewritten. */
export type VariablePatch = Partial<Omit<NewVariableInput, "clientId">>;

export async function updateVariable(
  userId: string,
  id: string,
  patch: VariablePatch,
): Promise<PlainVariable | null> {
  const oid = toObjectId(id);
  if (!oid) return null;
  await connectDb();
  const doc = await VariableExpense.findOneAndUpdate(
    { _id: oid, userId: userObjectId(userId), ...NOT_LINKED },
    { $set: pickFields(patch) },
    {
      returnDocument: "after",
      runValidators: true,
    },
  )
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

export async function deleteVariable(
  userId: string,
  id: string,
): Promise<boolean> {
  const oid = toObjectId(id);
  if (!oid) return false;
  await connectDb();
  const res = await VariableExpense.deleteOne({
    _id: oid,
    userId: userObjectId(userId),
    ...NOT_LINKED,
  }).exec();
  return res.deletedCount === 1;
}

/** Deletes up to MAX_BULK_IDS rows; invalid ids are ignored. */
export async function bulkDeleteVariable(
  userId: string,
  ids: string[],
): Promise<number> {
  const oids = cleanIds(ids);
  if (oids.length === 0) return 0;
  await connectDb();
  const res = await VariableExpense.deleteMany({
    userId: userObjectId(userId),
    _id: { $in: oids },
    ...NOT_LINKED,
  }).exec();
  return res.deletedCount ?? 0;
}

/** Re-categorises up to MAX_BULK_IDS rows; invalid ids are ignored. */
export async function bulkSetCategory(
  userId: string,
  ids: string[],
  categoryId: string,
): Promise<number> {
  const oids = cleanIds(ids);
  const cat = toObjectId(categoryId);
  if (oids.length === 0 || !cat) return 0;
  await connectDb();
  const res = await VariableExpense.updateMany(
    { userId: userObjectId(userId), _id: { $in: oids }, ...NOT_LINKED },
    { $set: { categoryId: cat } },
  ).exec();
  return res.modifiedCount ?? 0;
}

/**
 * Puts up to MAX_BULK_IDS rows in a group (null takes them out). With `from`,
 * only rows in that group now (null = in none) change: a list on screen can be
 * out of date, and must not take an expense out of another group. Returns the
 * ids it applied to.
 */
export async function bulkSetGroup(
  userId: string,
  ids: string[],
  groupId: string | null,
  from?: string | null,
): Promise<string[]> {
  const oids = cleanIds(ids);
  const group = groupId === null ? null : toObjectId(groupId);
  const only = from ? toObjectId(from) : null;
  if (oids.length === 0 || (groupId !== null && !group) || (from && !only)) return [];
  await connectDb();
  const where = {
    userId: userObjectId(userId),
    _id: { $in: oids },
    ...NOT_LINKED,
    ...(from === undefined ? {} : { groupId: only }),
  };
  const rows = await VariableExpense.find(where).select({ _id: 1 }).lean<{ _id: { toString(): string } }[]>().exec();
  await VariableExpense.updateMany(where, { $set: { groupId: group } }).exec();
  return rows.map((r) => r._id.toString());
}

export type VariableSummary = {
  monthTotalPaise: number;
  todayTotalPaise: number;
  todayCount: number;
};

/**
 * Single-aggregation summary used by the /variable anchor card. Returns
 * the running monthly total plus today's slice (total + count). All
 * three values come from one round-trip; the `(userId, date)` index
 * already covers the $match.
 *
 * "Today" is the user's calendar date in `timeZone` (default IST), so an
 * IST user at 00:00–05:30 sees today's spend, not yesterday's (UTC) date.
 * `now` is parameterized for testability.
 */
export async function variableSummary(
  userId: string,
  now: Date = new Date(),
  timeZone: string = DEFAULT_TIME_ZONE,
): Promise<VariableSummary> {
  await connectDb();
  const todayStart = todayInTimeZone(timeZone, now);
  const todayEnd = addUtcDays(todayStart, 1);
  const monthStart = startOfMonthUtc(todayStart);
  const nextMonthStart = startOfNextMonthUtc(todayStart);

  const isToday = {
    $and: [{ $gte: ["$date", todayStart] }, { $lt: ["$date", todayEnd] }],
  };

  const rows = await VariableExpense.aggregate<{
    monthTotal: number;
    todayTotal: number;
    todayCount: number;
  }>([
    {
      $match: {
        userId: userObjectId(userId),
        date: { $gte: monthStart, $lt: nextMonthStart },
      },
    },
    {
      $group: {
        _id: null,
        monthTotal: { $sum: "$amountPaise" },
        todayTotal: {
          $sum: { $cond: [isToday, "$amountPaise", 0] },
        },
        todayCount: {
          $sum: { $cond: [isToday, 1, 0] },
        },
      },
    },
  ]).exec();

  const r = rows[0];
  return {
    monthTotalPaise: r?.monthTotal ?? 0,
    todayTotalPaise: r?.todayTotal ?? 0,
    todayCount: r?.todayCount ?? 0,
  };
}

export type VariableRangeBucket = {
  start: Date;
  paise: number;
  count: number;
};

export type VariableRangeSummary = {
  totalPaise: number;
  count: number;
  buckets: VariableRangeBucket[];
  bucketUnit: BucketUnit;
  previousPeriodTotalPaise: number | null;
  rangeStart: Date | null;
  rangeEnd: Date | null;
  /** The earlier window previousPeriodTotalPaise covers (see comparison.ts). */
  comparison: Comparison | null;
  /** Days of the range gone by, for a per-day average (≥ 1). */
  elapsedDays: number;
  /** Spend per category in the range, largest first. */
  byCategory: {
    categoryId: string;
    totalPaise: number;
    count: number;
    /** The part that counts in budgets: without groups kept out of them. */
    budgetedPaise: number;
  }[];
};

/**
 * Aggregate the totals + time-bucketed spend + prior-period total for
 * one filter. Powers the `/variable` summary card and trend chart.
 *
 * Behaviour:
 *   - `start`/`end` unbounded ("All time") → first resolves the user's
 *     earliest expense date; if the user has no expenses at all,
 *     returns an empty summary; no prior-period total is meaningful.
 *   - When both bounds are set → the prior window comes from
 *     rangeProgress (features/variable/lib/comparison.ts): whole months
 *     compare with the months before, only up to today while running.
 *   - `text` and `categoryIds` filters narrow both current and prior
 *     windows identically, so the delta compares like-for-like.
 *   - Bucket boundaries are computed in JS to guarantee gap-filled bars
 *     (Mongo's `$group` skips buckets with zero matching documents).
 */
export async function variableRangeSummary(
  userId: string,
  opts: ListVariableOptions = {},
  /** The user's day (todayInTimeZone): a running range compares only the
   *  days so far. Defaults to the UTC day. */
  today: Date = new Date(),
): Promise<VariableRangeSummary> {
  await connectDb();

  // Resolve effective range for the "All time" case.
  let effectiveStart = opts.start ?? null;
  let effectiveEnd = opts.end ?? null;
  const isAllTime = effectiveStart === null && effectiveEnd === null;
  const needsBoundResolution = effectiveStart === null || effectiveEnd === null;

  if (needsBoundResolution) {
    const [row] = await VariableExpense.aggregate<{ min: Date; max: Date }>([
      { $match: { userId: userObjectId(userId) } },
      { $group: { _id: null, min: { $min: "$date" }, max: { $max: "$date" } } },
    ]).exec();
    if (!row) {
      return {
        totalPaise: 0,
        count: 0,
        buckets: [],
        bucketUnit: "day",
        previousPeriodTotalPaise: null,
        rangeStart: null,
        rangeEnd: null,
        comparison: null,
        elapsedDays: 1,
        byCategory: [],
      };
    }
    if (effectiveStart === null) effectiveStart = row.min;
    if (effectiveEnd === null) effectiveEnd = row.max;
  }

  // Every downstream computation needs concrete dates.
  const rangeStart = effectiveStart as Date;
  const rangeEnd = effectiveEnd as Date;

  const { unit, buckets: expectedBuckets } = bucketBoundaries(
    rangeStart,
    rangeEnd,
  );

  // buildFilter already coerces userId / categoryIds to ObjectIds, which
  // aggregations need (they don't get .find()'s automatic casting).
  // Keyset cursors are meaningless for a summary — drop `before`.
  const currentFilter = buildFilter(userId, {
    ...opts,
    before: undefined,
    endExclusive: undefined,
    start: rangeStart,
    end: rangeEnd,
  });

  // Prior window is only meaningful when the user actually bounded the filter.
  // "All time" opts.start === null → no prior comparison.
  const includePrior = !isAllTime && opts.start != null && opts.end != null;
  const progress = rangeProgress(rangeStart, rangeEnd, today);
  const comparison = includePrior ? progress.comparison : null;
  const priorStart: Date | null = comparison?.priorStart ?? null;
  const priorEnd: Date | null = comparison?.priorEnd ?? null;

  const priorFilterPromise: Promise<{ total: number } | null> =
    includePrior && priorStart && priorEnd
      ? VariableExpense.aggregate<{ total: number }>([
          {
            $match: buildFilter(userId, {
              ...opts,
              before: undefined,
              endExclusive: undefined,
              start: priorStart,
              end: priorEnd,
            }),
          },
          { $group: { _id: null, total: { $sum: "$amountPaise" } } },
        ])
          .exec()
          .then((rows) => rows[0] ?? { total: 0 })
      : Promise.resolve(null);

  const outsideBudgets = cleanIds(await groupIdsOutsideBudgets(userId));

  const currentPromise = VariableExpense.aggregate<{
    _id: null | { totalsRow?: true; bucketStart?: Date };
    total?: number;
    count?: number;
    paise?: number;
    docCount?: number;
  }>([
    { $match: currentFilter },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              total: { $sum: "$amountPaise" },
              count: { $sum: 1 },
            },
          },
        ],
        byCategory: [
          {
            $group: {
              _id: "$categoryId",
              total: { $sum: "$amountPaise" },
              budgeted: {
                $sum: { $cond: [{ $in: ["$groupId", outsideBudgets] }, 0, "$amountPaise"] },
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { total: -1 } },
        ],
        buckets: [
          {
            $group: {
              _id: {
                $dateTrunc: {
                  date: "$date",
                  unit,
                  timezone: "UTC",
                  ...(unit === "week" ? { startOfWeek: "monday" } : {}),
                },
              },
              paise: { $sum: "$amountPaise" },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ]).exec();

  const [currentRows, priorRow] = await Promise.all([
    currentPromise,
    priorFilterPromise,
  ]);

  // $facet returns exactly one document with two arrays.
  const facet = (currentRows[0] ?? {}) as unknown as {
    totals?: Array<{ total: number; count: number }>;
    buckets?: Array<{ _id: Date; paise: number; count: number }>;
    byCategory?: Array<{ _id: { toString(): string }; total: number; budgeted: number; count: number }>;
  };
  const totalPaise = facet.totals?.[0]?.total ?? 0;
  const count = facet.totals?.[0]?.count ?? 0;

  // Merge sparse Mongo buckets with the pre-computed expected boundaries.
  const bucketByKey = new Map<number, { paise: number; count: number }>();
  for (const b of facet.buckets ?? []) {
    bucketByKey.set(new Date(b._id).getTime(), {
      paise: b.paise,
      count: b.count,
    });
  }
  const buckets: VariableRangeBucket[] = expectedBuckets.map((start) => {
    const hit = bucketByKey.get(start.getTime());
    return { start, paise: hit?.paise ?? 0, count: hit?.count ?? 0 };
  });

  return {
    totalPaise,
    count,
    buckets,
    bucketUnit: unit,
    previousPeriodTotalPaise: priorRow ? priorRow.total : null,
    rangeStart,
    rangeEnd,
    comparison,
    elapsedDays: progress.elapsedDays,
    byCategory: (facet.byCategory ?? []).map((c) => ({
      categoryId: c._id.toString(),
      totalPaise: c.total,
      count: c.count,
      budgetedPaise: c.budgeted,
    })),
  };
}

/**
 * Other expenses that look like the same purchase: same day, amount and
 * category. Used to warn right after a save (with Undo), never to block.
 */
export async function countLikelyDuplicates(
  userId: string,
  e: Pick<PlainVariable, "id" | "date" | "amountPaise" | "categoryId">,
): Promise<number> {
  await connectDb();
  const id = toObjectId(e.id);
  const day = new Date(e.date);
  const category = toObjectId(e.categoryId);
  if (!id || !category || Number.isNaN(day.getTime())) return 0;
  return VariableExpense.countDocuments({
    userId: userObjectId(userId),
    _id: { $ne: id },
    date: { $gte: day, $lt: exclusiveEndOfDay(day) },
    amountPaise: e.amountPaise,
    categoryId: category,
  }).exec();
}

// ---------------------------------------------------------------- imports

/** What a screenshot import compares against: just the matching fields. */
export type ImportComparable = {
  id: string;
  date: Date;
  amountPaise: number;
  note: string | null;
  categoryId: string;
  clientId: string | null;
};

/**
 * Expenses in an inclusive date range, for duplicate checks; also the
 * recent notes that teach category suggestions. Capped: a screenshot
 * covers weeks, not years.
 */
export async function listVariableForImport(
  userId: string,
  start: Date,
  end: Date,
): Promise<ImportComparable[]> {
  await connectDb();
  const docs = await VariableExpense.find({
    userId: userObjectId(userId),
    date: { $gte: start, $lt: new Date(end.getTime() + 86_400_000) },
  })
    .sort({ date: -1, _id: -1 })
    .limit(3000)
    .select({ date: 1, amountPaise: 1, note: 1, categoryId: 1, clientId: 1 })
    .lean<
      {
        _id: { toString(): string };
        date: Date;
        amountPaise: number;
        note: string | null;
        categoryId: { toString(): string };
        clientId?: string;
      }[]
    >()
    .exec();
  return docs.map((d) => ({
    id: d._id.toString(),
    date: d.date,
    amountPaise: d.amountPaise,
    note: d.note ?? null,
    categoryId: d.categoryId.toString(),
    clientId: d.clientId ?? null,
  }));
}

/** Recent notes and payees with their categories, newest first. */
export async function recentVariableNotes(
  userId: string,
  limit = 600,
): Promise<{ note: string | null; payee: string | null; categoryId: string }[]> {
  await connectDb();
  const docs = await VariableExpense.find({
    userId: userObjectId(userId),
    $or: [{ note: { $type: "string", $ne: "" } }, { payee: { $type: "string" } }],
  })
    .sort({ date: -1, _id: -1 })
    .limit(limit)
    .select({ note: 1, payee: 1, categoryId: 1 })
    .lean<{ note?: string | null; payee?: string | null; categoryId: { toString(): string } }[]>()
    .exec();
  return docs.map((d) => ({
    note: d.note ?? null,
    payee: d.payee ?? null,
    categoryId: d.categoryId.toString(),
  }));
}

export type ImportRow = {
  clientId: string;
  date: Date;
  amountPaise: number;
  currency: string;
  categoryId: string;
  note: string | null;
  groupId?: string | null;
};

/**
 * Insert imported rows in one transaction. Rows whose clientId already
 * exists (an earlier import of the same screenshot) are skipped, so a
 * retried or repeated import never doubles anything.
 */
export async function insertImportedVariables(
  userId: string,
  rows: readonly ImportRow[],
): Promise<{ added: number; skipped: number }> {
  const uid = userObjectId(userId);
  return runInTransaction(async (session) => {
    const existing = await VariableExpense.find({
      userId: uid,
      clientId: { $in: rows.map((r) => r.clientId) },
    })
      .select({ clientId: 1 })
      .session(session)
      .lean<{ clientId: string }[]>()
      .exec();
    const have = new Set(existing.map((d) => d.clientId));
    const fresh = rows.filter((r) => !have.has(r.clientId));
    if (fresh.length > 0) {
      await VariableExpense.insertMany(
        fresh.map((r) => ({ ...pickFields(r), clientId: r.clientId, tags: [], userId: uid })),
        { session, ordered: true },
      );
    }
    return { added: fresh.length, skipped: rows.length - fresh.length };
  });
}
