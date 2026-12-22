# 28 · Production readiness review

Date: 2026-12-22 · Branch: `perf-theming-and-backlog` (uncommitted) · Scope: everything done in backlog items E1–28.

## Verdict

**Ready to ship after two deploy steps and a review of the diff.** No known critical defects are open. The remaining items are a deploy step, process risk (one very large uncommitted change), and medium-priority gaps listed below. "Production ready" is claimed only with those caveats.

## What was checked (all on 2026-12-22)

| Check | Result |
|---|---|
| `pnpm typecheck` | ✅ clean |
| `pnpm lint` | ✅ 0 errors, 0 warnings |
| `pnpm test` | ✅ 53 files, **569 tests** passed |
| `pnpm test:e2e` | ✅ 5/5 browser smoke tests (local Chrome, local DB) |
| `pnpm build` | ✅ exit 0 (log: scratchpad `build-final.log`) |
| Production server smoke test (`next start`, local replica set) | ✅ strict CSP with nonce, `X-Frame-Options: DENY`, HSTS, Referrer-Policy. 9 key pages and search return 200 with no error boundary. Home 26–80ms locally. |
| Cross-user isolation (2 real accounts) | ✅ search, Spending API, Budgets, Reports show no other user's data |
| Public API currency rules (real token, USD user) | ✅ default → USD, `"INR"` → 400, `"usd"` → USD |
| Accessibility sweep (14 pages, light and dark, phone and desktop) | ✅ after fixes (item 25) |
| Empty account (fresh user) | ✅ all 12 main pages render, with onboarding and empty states |

## Findings by priority

### Critical
None open.

### High
1. **Deploy step: build the new indexes.** With the production `MONGODB_URI`, first run `pnpm db:sync-indexes -- --dry-run` (read-only; lists what would be created and **dropped**: `syncIndexes()` drops undeclared indexes), then `pnpm db:sync-indexes`. autoIndex is off in production. It adds `push_subscriptions {endpoint}` (unique) and `{userId}`, `budgets {userId, categoryId, effectiveFrom}` (unique: this is what prevents duplicate budget rows under concurrent saves) and `expense_payments {userId, cycleStart}` (month attribution was a collection scan). Both are additive. Rollback: drop the index. Nothing else needs a migration: new Settings fields (`notifications`, `onboardingDismissed`) are optional and read with defaults.
2. **The change set is very large and uncommitted** (perf, theming, items E1–28 on one branch). Review it and split it into commits per item before merging. `backlog.md` and `docs/audits/*` give a per-item map.
3. **Product decision (item 6), kept at the safe default:** should a late payment for an old cycle count in the month it was paid? Today arrears count in the current month only, and past months are never rewritten. Answering "yes" would change historical months, so the behaviour is unchanged until you decide otherwise.

### Medium
4. ~~No rate limiting on internal routes~~ **Done:** per-user limits (search 60/min, Spending list and summary 180/min) via the existing Mongo-backed limiter, which fails open for these own-data reads.
5. ~~No end-to-end tests~~ **Done:** `pnpm test:e2e`, a Playwright suite in installed Chrome: signup and onboarding, log and Undo, add a bill and mark it paid, set a budget, two-user isolation. 5/5 passing. It refuses non-local databases (`e2e/README.md`).
6. **Home does more work per load** now that it carries the bell (reuses the Insights loaders) and the onboarding check. It is still fast locally and both stream in Suspense, so they never block the hero. Re-measure on Atlas after deploy.
7. **Screen-reader pass by ear** (VoiceOver/NVDA) is still needed. The structure is verified by script.

### Low
8. Multi-currency: guarded, not supported. Design and decisions in `24-multi-currency.md`.
9. ~~Push notifications~~ **Done:** opt-in 'Send to this device' (Settings → Defaults), daily cron at 02:30 UTC (Hobby-compatible), at most one push per local day, 07:00–21:59, new items only. Signing out unsubscribes the device; click-through is same-origin only. Verified against a local fake push service: encrypted aes128gcm payload with a VAPID signature, a 410 'gone' device deleted, same-day and night runs skipped. **Needs the env vars from `docs/deploy-vercel-atlas.md` to switch on.**
10. `next dev` (Turbopack 16.5.3) crashed once with an internal panic (`turbo-tasks` stale task reference). Upstream bug, dev only. A restart fixes it.

## Fixed during this review
- The public API schema hard-coded `currency: "INR"`, so with the new guard a non-INR user's API calls would all have failed. It now defaults to the user's currency (OpenAPI updated, schema tests updated to the new contract, verified with a real token).
- The single-key shortcut guard now ignores non-modal `role="dialog"` banners (the iOS install hint).

## Where everything is
`docs/audits/`: E1 UX review, 06 calculations, 24 multi-currency, 25 accessibility, 27 visual consistency, this file. `docs/metrics.md` and `docs/design-system.md` (now with States and Chips). The per-item log is in `backlog.md`.
