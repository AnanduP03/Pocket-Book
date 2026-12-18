/**
 * Registry of every model plus a helper that reconciles their indexes.
 * Used by `pnpm db:sync-indexes` (db/sync-indexes.ts) and the seed scripts.
 * `syncIndexes()` also DROPS indexes no longer declared in a schema.
 */
import type { Model } from "mongoose";
import { connectDb } from "@/db/client";
import { ApiToken } from "@/db/models/ApiToken";
import { Category } from "@/db/models/Category";
import { ExpensePayment } from "@/db/models/ExpensePayment";
import { FixedExpense } from "@/db/models/FixedExpense";
import { IncomeEntry } from "@/db/models/IncomeEntry";
import { MutationLock } from "@/db/models/MutationLock";
import { RateLimit } from "@/db/models/RateLimit";
import { Receivable } from "@/db/models/Receivable";
import { Recovery } from "@/db/models/Recovery";
import { SavingsEntry } from "@/db/models/SavingsEntry";
import { Settings } from "@/db/models/Settings";
import { User } from "@/db/models/User";
import { VariableExpense } from "@/db/models/VariableExpense";

const MODELS: Model<never>[] = [
  User,
  Settings,
  Category,
  FixedExpense,
  ExpensePayment,
  VariableExpense,
  IncomeEntry,
  SavingsEntry,
  Receivable,
  Recovery,
  ApiToken,
  RateLimit,
  MutationLock,
] as unknown as Model<never>[];

export async function syncAllIndexes(
  log: (msg: string) => void = console.log,
): Promise<void> {
  await connectDb();
  for (const m of MODELS) {
    const dropped = await m.syncIndexes();
    log(
      `  ${m.collection.collectionName}: synced` +
        (dropped.length > 0 ? ` (dropped: ${dropped.join(", ")})` : ""),
    );
  }
}
