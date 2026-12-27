/**
 * Registry of every model plus a helper that reconciles their indexes.
 * Used by `pnpm db:sync-indexes` (db/sync-indexes.ts) and the seed scripts.
 * `syncIndexes()` also DROPS indexes no longer declared in a schema.
 */
import type { Model } from "mongoose";
import { connectDb } from "@/db/client";
import { ApiToken } from "@/db/models/ApiToken";
import { Budget } from "@/db/models/Budget";
import { Card } from "@/db/models/Card";
import { CardPayment } from "@/db/models/CardPayment";
import { Category } from "@/db/models/Category";
import { ExpensePayment } from "@/db/models/ExpensePayment";
import { FixedExpense } from "@/db/models/FixedExpense";
import { Group } from "@/db/models/Group";
import { IncomeEntry } from "@/db/models/IncomeEntry";
import { IncomeReceipt } from "@/db/models/IncomeReceipt";
import { IncomeSource } from "@/db/models/IncomeSource";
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
  Budget,
  FixedExpense,
  ExpensePayment,
  VariableExpense,
  Card,
  CardPayment,
  Group,
  IncomeEntry,
  IncomeSource,
  IncomeReceipt,
  SavingsEntry,
  Receivable,
  Recovery,
  ApiToken,
  RateLimit,
  MutationLock,
] as unknown as Model<never>[];

export async function syncAllIndexes(
  log: (msg: string) => void = console.log,
  opts: { dryRun?: boolean } = {},
): Promise<{ toCreate: number; toDrop: number }> {
  await connectDb();
  if (opts.dryRun) {
    // Read-only preview: what a real sync would build and DROP.
    let toCreate = 0;
    let toDrop = 0;
    for (const m of MODELS) {
      const diff = await m.diffIndexes();
      toCreate += diff.toCreate.length;
      toDrop += diff.toDrop.length;
      const parts = [
        diff.toCreate.length ? `create ${JSON.stringify(diff.toCreate)}` : "",
        diff.toDrop.length ? `DROP ${diff.toDrop.join(", ")}` : "",
      ].filter(Boolean);
      log(`  ${m.collection.collectionName}: ${parts.length ? parts.join("; ") : "up to date"}`);
    }
    return { toCreate, toDrop };
  }
  for (const m of MODELS) {
    const dropped = await m.syncIndexes();
    log(
      `  ${m.collection.collectionName}: synced` +
        (dropped.length > 0 ? ` (dropped: ${dropped.join(", ")})` : ""),
    );
  }
  return { toCreate: -1, toDrop: -1 };
}
