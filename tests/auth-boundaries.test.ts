import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Static guards for the two rules that keep one user's money away from
 * another's (the repo has no DB tests, so these read the source):
 *
 *  1. Every exported server action authenticates (requireUser /
 *     getCurrentUser / requireToken), or is on the reviewed list below.
 *  2. Every repository function that touches user data takes `userId` as
 *     its first parameter, so callers can't forget to scope a query.
 *
 * A new exception must be added here on purpose, with a reason.
 */

const ROOT = path.resolve(__dirname, "..");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

/** Server actions that may skip the check, and why. */
const ACTION_EXCEPTIONS: Record<string, string> = {
  "app/auth/signup/actions.ts#signupAction": "public by design; rate-limited per IP",
  "features/dashboard/actions.ts#fetchDashboardBreakdownsAction": "delegates to fetchDashboardBreakdowns (requireUser)",
  "features/dashboard/actions.ts#fetchDashboardDailyAction": "delegates to fetchDashboardDaily (requireUser)",
  "features/dashboard/wrapup-actions.ts#fetchMonthEndWrapupAction": "delegates to fetchMonthEndWrapup (requireUser)",
};

/** Repository functions not scoped by user, and why. */
const REPO_EXCEPTIONS = new Set([
  "api-tokens#findApiTokenByHash", // the token lookup that establishes the user
  "api-tokens#touchLastUsed", // runs after the token was authenticated
  "categories#categoryUsageTotal", // pure helper
  "categories#categoryLockKey",
  "categories#lockCategory", // lock by id inside a user-scoped transaction
  "receivables#receivableLockKey",
  "push#listUserIdsWithPush", // the cron job's fan-out; cron-secret guarded
  // users.ts is the identity store itself: lookups by id/email are its job.
  "users#*",
]);

describe("auth boundaries", () => {
  it("every exported server action authenticates", () => {
    const missing: string[] = [];
    for (const file of walk(ROOT).filter((f) => /\/(app|features|lib)\//.test(f))) {
      const src = readFileSync(file, "utf8");
      if (!/^["']use server["'];?/m.test(src)) continue;
      const rel = path.relative(ROOT, file);
      const re = /export async function (\w+)\s*\(/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        const next = src.indexOf("\nexport ", m.index + 1);
        const body = src.slice(m.index, next === -1 ? undefined : next);
        const key = `${rel}#${m[1]}`;
        if (/requireUser\(|getCurrentUser\(|requireToken\(/.test(body)) continue;
        if (key in ACTION_EXCEPTIONS) continue;
        missing.push(key);
      }
    }
    expect(missing).toEqual([]);
  });

  it("repository functions take userId first", () => {
    const unscoped: string[] = [];
    const dir = path.join(ROOT, "db/repositories");
    for (const name of readdirSync(dir).filter((n) => n.endsWith(".ts") && !n.endsWith(".test.ts"))) {
      const repo = name.replace(/\.ts$/, "");
      const src = readFileSync(path.join(dir, name), "utf8");
      const re = /export (?:async )?function (\w+)\s*\(\s*(\w+)?|export const (\w+) = cache\(\s*async \(\s*(\w+)/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(src))) {
        const fn = m[1] ?? m[3]!;
        const first = m[2] ?? m[4];
        if (first === "userId") continue;
        if (REPO_EXCEPTIONS.has(`${repo}#${fn}`) || REPO_EXCEPTIONS.has(`${repo}#*`)) continue;
        unscoped.push(`${repo}#${fn}(${first ?? ""})`);
      }
    }
    expect(unscoped).toEqual([]);
  });
});
