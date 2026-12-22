/**
 * Build / reconcile every collection's indexes against the Mongoose
 * schemas. `autoIndex` is off in production (see db/client.ts), so run
 * this as a deploy step:
 *
 *   pnpm db:sync-indexes -- --dry-run   # preview: what would be created/DROPPED
 *   pnpm db:sync-indexes
 *
 * `syncIndexes()` also DROPS indexes that are no longer declared in a
 * schema. Unique-index builds fail loudly if existing data violates them;
 * fix the data and re-run.
 */
import { connectDb, disconnectDb, transactionsSupported } from "@/db/client";
import { syncAllIndexes } from "@/db/indexes";

async function main(): Promise<void> {
  await connectDb();
  if (!(await transactionsSupported())) {
    console.warn(
      "WARNING: this MongoDB deployment is not a replica set; the app's " +
        "transactional writes will fail until it is.",
    );
  }
  if (process.argv.includes("--dry-run")) {
    console.log("Dry run: nothing will change.");
    const { toCreate, toDrop } = await syncAllIndexes(console.log, { dryRun: true });
    console.log(`Would create ${toCreate} and DROP ${toDrop} index(es).`);
    if (toDrop > 0) console.log("Check the DROP lines before running for real.");
    return;
  }
  console.log("Syncing indexes…");
  await syncAllIndexes();
  console.log("Done.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => disconnectDb());
