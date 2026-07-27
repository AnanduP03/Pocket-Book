import "server-only";
import mongoose from "mongoose";
import {
  VariableExpense,
  type VariableExpenseDoc,
} from "@/db/models/VariableExpense";
import { connectDb } from "@/db/client";
import { endOfMonthUtc, startOfMonthUtc, utcMidnight } from "@/lib/format/date";
import {
  bucketBoundaries,
  type BucketUnit,
} from "@/features/variable/lib/bucket-boundaries";

export type PlainVariable = {
  id: string;
  date: Date;
  amountPaise: number;
  currency: string;
  categoryId: string;
  note: string | null;
  tags: string[];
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
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

export type ListVariableOptions = {
  start?: Date;
  end?: Date;
  categoryIds?: string[];
  text?: string;
  limit?: number;
  skip?: number;
};

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildFilter(
  userId: string,
  opts: ListVariableOptions,
): Record<string, unknown> {
  const filter: Record<string, unknown> = { userId };
  if (opts.start || opts.end) {
    const range: Record<string, Date> = {};
    if (opts.start) range.$gte = opts.start;
    if (opts.end) range.$lte = opts.end;
    filter.date = range;
  }
  if (opts.categoryIds?.length) filter.categoryId = { $in: opts.categoryIds };
  if (opts.text)
    filter.note = { $regex: escapeRegex(opts.text), $options: "i" };
  return filter;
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

export async function listVariableWithCount(
  userId: string,
  opts: ListVariableOptions = {},
): Promise<{ items: PlainVariable[]; total: number }> {
  await connectDb();
  const filter = buildFilter(userId, opts);
  const [docs, total] = await Promise.all([
    VariableExpense.find(filter)
      .sort({ date: -1, _id: -1 })
      .skip(opts.skip ?? 0)
      .limit(opts.limit ?? 20)
      .lean<Lean[]>()
      .exec(),
    VariableExpense.countDocuments(filter).exec(),
  ]);
  return { items: docs.map(toPlain), total };
}

export async function getVariableById(
  userId: string,
  id: string,
): Promise<PlainVariable | null> {
  await connectDb();
  const doc = await VariableExpense.findOne({ _id: id, userId })
    .lean<Lean | null>()
    .exec();
  return doc ? toPlain(doc) : null;
}

export type NewVariableInput = Omit<
  PlainVariable,
  "id" | "createdAt" | "updatedAt"
>;

export async function createVariable(
  userId: string,
  input: NewVariableInput,
): Promise<PlainVariable> {
  await connectDb();
  const created = await VariableExpense.create({ ...input, userId });
  return toPlain(created.toObject() as unknown as Lean);
}

export type VariablePatch = Partial<NewVariableInput>;

export async function updateVariable(
  userId: string,
  id: string,
  patch: VariablePatch,
): Promise<PlainVariable | null> {
  await connectDb();
  const doc = await VariableExpense.findOneAndUpdate(
    { _id: id, userId },
    patch,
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
  await connectDb();
  const res = await VariableExpense.deleteOne({ _id: id, userId }).exec();
  return res.deletedCount === 1;
}

export async function bulkDeleteVariable(
  userId: string,
  ids: string[],
): Promise<number> {
  if (ids.length === 0) return 0;
  await connectDb();
  const res = await VariableExpense.deleteMany({
    userId,
    _id: { $in: ids },
  }).exec();
  return res.deletedCount ?? 0;
}

export async function bulkSetCategory(
  userId: string,
  ids: string[],
  categoryId: string,
): Promise<number> {
  if (ids.length === 0) return 0;
  await connectDb();
  const res = await VariableExpense.updateMany(
    { userId, _id: { $in: ids } },
    { $set: { categoryId } },
  ).exec();
  return res.modifiedCount ?? 0;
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
 * `now` is parameterized for testability — call sites can leave it
 * defaulted to `new Date()`.
 */
export async function variableSummary(
  userId: string,
  now: Date = new Date(),
): Promise<VariableSummary> {
  await connectDb();
  const monthStart = startOfMonthUtc(now);
  const monthEnd = endOfMonthUtc(now);
  const todayStart = utcMidnight(now);

  const rows = await VariableExpense.aggregate<{
    monthTotal: number;
    todayTotal: number;
    todayCount: number;
  }>([
    {
      $match: {
        userId: new mongoose.Types.ObjectId(userId),
        date: { $gte: monthStart, $lte: monthEnd },
      },
    },
    {
      $group: {
        _id: null,
        monthTotal: { $sum: "$amountPaise" },
        todayTotal: {
          $sum: {
            $cond: [{ $gte: ["$date", todayStart] }, "$amountPaise", 0],
          },
        },
        todayCount: {
          $sum: { $cond: [{ $gte: ["$date", todayStart] }, 1, 0] },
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
};

/**
 * Aggregate the totals + time-bucketed spend + prior-period total for
 * one filter. Powers the `/variable` summary card and trend chart.
 *
 * Behaviour:
 *   - `start`/`end` unbounded ("All time") → first resolves the user's
 *     earliest expense date; if the user has no expenses at all,
 *     returns an empty summary; no prior-period total is meaningful.
 *   - When both bounds are set → prior period is the same-length window
 *     immediately before `start` (adjacent, non-overlapping).
 *   - `text` and `categoryIds` filters narrow both current and prior
 *     windows identically, so the delta compares like-for-like.
 *   - Bucket boundaries are computed in JS to guarantee gap-filled bars
 *     (Mongo's `$group` skips buckets with zero matching documents).
 */
export async function variableRangeSummary(
  userId: string,
  opts: ListVariableOptions = {},
): Promise<VariableRangeSummary> {
  await connectDb();

  // Resolve effective range for the "All time" case.
  let effectiveStart = opts.start ?? null;
  let effectiveEnd = opts.end ?? null;
  const isAllTime = effectiveStart === null && effectiveEnd === null;
  const needsBoundResolution = effectiveStart === null || effectiveEnd === null;

  if (needsBoundResolution) {
    const [row] = await VariableExpense.aggregate<{ min: Date; max: Date }>([
      { $match: { userId: new mongoose.Types.ObjectId(userId) } },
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

  // Aggregations don't get the automatic string→ObjectId casting that
  // .find() does — override userId + categoryId on the raw filter.
  const categoryIdMatch = opts.categoryIds?.length
    ? { $in: opts.categoryIds.map((id) => new mongoose.Types.ObjectId(id)) }
    : null;

  // Current-window filter uses buildFilter to inherit text + categoryIds handling.
  const currentFilter = {
    ...buildFilter(userId, {
      ...opts,
      start: rangeStart,
      end: rangeEnd,
    }),
    userId: new mongoose.Types.ObjectId(userId),
    ...(categoryIdMatch ? { categoryId: categoryIdMatch } : {}),
  } as Record<string, unknown>;

  // Prior window is only meaningful when the user actually bounded the filter.
  // "All time" opts.start === null → no prior comparison.
  const includePrior = !isAllTime && opts.start != null && opts.end != null;
  let priorStart: Date | null = null;
  let priorEnd: Date | null = null;
  if (includePrior) {
    const DAY_MS = 86_400_000;
    const spanMs = rangeEnd.getTime() - rangeStart.getTime();
    priorEnd = new Date(rangeStart.getTime() - DAY_MS);
    priorStart = new Date(priorEnd.getTime() - spanMs);
  }

  const priorFilterPromise: Promise<{ total: number } | null> =
    includePrior && priorStart && priorEnd
      ? VariableExpense.aggregate<{ total: number }>([
          {
            $match: {
              ...buildFilter(userId, {
                ...opts,
                start: priorStart,
                end: priorEnd,
              }),
              userId: new mongoose.Types.ObjectId(userId),
              ...(categoryIdMatch ? { categoryId: categoryIdMatch } : {}),
            },
          },
          { $group: { _id: null, total: { $sum: "$amountPaise" } } },
        ])
          .exec()
          .then((rows) => rows[0] ?? { total: 0 })
      : Promise.resolve(null);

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
  };
}
