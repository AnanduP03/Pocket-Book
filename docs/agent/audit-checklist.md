# Audit fix checklist

Source of truth for the Tier 1-5 audit work. Tick items only after verifying in code.
Waves: W1A ledger, W1B actions/tz, W1C security/API (running in parallel on disjoint files), then W2 UI + UX/perf, then W3 cleanup, then verify.

## Foundation
- [x] `lib/action-result.ts` shared result/error helpers
- [x] `todayInTimeZone` / `DEFAULT_TIME_ZONE` in `lib/format/date.ts`

## Tier 1 - correctness, integrity, security
- [x] Dependency upgrades (next, next-auth, mongoose, zod) + `pnpm audit` rerun  (W1C) ✔ W1C (untested signed-in flows)
- [x] `requireUser()` in `app/(app)/layout.tsx`  (W1C) ✔ W1C (untested signed-in flows)
- [ ] Sweep recomputed server-side, goal ids validated  (W1A)
- [ ] Idempotent sweep/cover/withdraw, mark-paid unique cycle, transactions  (W1A)
- [x] REST `Idempotency-Key` -> clientId  (W1C + W1B) ✔ W1C (untested signed-in flows)
- [ ] Timezone: settings.timeZone, correct "today" everywhere  (W1B, UI hooks W2)
- [ ] API strict dates, half-open month ranges  (W1B, W1A, W1C)
- [~] Category ownership/type checks: variable/income/settings/categories done (W1B); fixed/REST pending (W1A, W1C)
- [ ] No raw errors to clients; shared action-result in every actions file  (W1A, W1B, W1C)
- [ ] Offline queue: rejected items, per-user scope, clear on sign-out, pending count  (W2 UX)
- [ ] Seed default categories at signup + empty-state CTA  (W1C signup, W2 UI)
- [ ] Fixed history uses actual payments  (W1A)

## Tier 2 - security hardening / API contract
- [x] Session revocation (sessionVersion)  (W1C) ✔ W1C (untested signed-in flows)
- [x] Rate limit: trusted IP, fail closed, atomic, per-token, Retry-After  (W1C) ✔ W1C (untested signed-in flows)
- [x] Login lockout abuse, enumeration timing  (W1C) ✔ W1C (untested signed-in flows)
- [ ] ID validation + array caps in actions  (W1A, W1B, W1C)
- [x] CSV formula injection  (W1C) ✔ W1C (untested signed-in flows)
- [x] CSP script-src nonce  (W1C) ✔ W1C (untested signed-in flows)
- [x] Service worker clears private caches  (W1C) ✔ W1C (untested signed-in flows)
- [x] API pagination/filters/error envelope/headers/405/415/413  (W1C) ✔ W1C (untested signed-in flows)
- [x] Registry source of truth + openapi.json  (W1C) ✔ W1C (untested signed-in flows)
- [x] GET/PATCH/DELETE variable/[id]  (W1C) ✔ W1C (untested signed-in flows)
- [ ] Category delete race, receivable ledger, legacy goal id  (W1A, W1B)
- [ ] Indexes (variable list, payments), autoIndex off in prod  (W1A, W1B)

## Tier 3 - performance / UX
- [ ] Reads off server actions (GET/SSR initialData)  (W2 UX)
- [ ] staleTimes + Suspense + loading.tsx  (W2 UX/UI)
- [ ] Insights recharts lazy; quick-log sheet lazy; /fixed waterfall  (W2 UX)
- [ ] Undoable delete (single hook), mark-paid undo, rollback on failure  (W2 UX)
- [ ] MoneyInput leading zero; global mutation onError; toast offset  (W2 UX)
- [ ] Offline banner copy + pending count  (W2 UX)
- [ ] Yesterday chip, CSV rupees column, export zip/share  (W2 UX)

## Tier 4 - UI
- [ ] Goal page paise text; density toggle; desktop padding  (W2 UI)
- [ ] Series colour tokens (fixed/variable/free)  (W2 UI)
- [ ] Numpad currency symbol / decimals  (W2 UI)
- [ ] Contrast tokens, 44px targets, SegmentedControl, aria-live, theme-color  (W2 UI)
- [ ] InlineError + isError handling, skeletons, error.tsx  (W2 UI)
- [ ] BackLink/PageHeader/Card/Sheet consistency, ProfileSheet  (W2 UI)
- [ ] Type scale, `.tabular-nums` rename, text selection, Switch off state  (W2 UI)

## Tier 5 - code quality
- [ ] Dead code purge (~1000 lines), unused exports, empty root files  (W3)
- [ ] Query-key factory + invalidateFor  (W3)
- [ ] `useUndoableDelete` (with W2 UX), typed events, Plain* types to db/types.ts  (W3)
- [ ] Rename `relative-due-test.ts`; missing tests (goal-shares, forecast-cone, classifyClimate, log-queue)  (W3)
- [ ] CLAUDE.md/README updated  (W3)

## Carry-over for W2 (from W1B)
- [ ] Pass `settings.timeZone` to `useLogExpense(...)`; variable form default date via tz
- [ ] Settings UI: time zone picker
- [ ] Callers of changed signatures re-checked (typecheck)

## Final
- [ ] `pnpm typecheck` / `lint` / `test` / `build` green
- [ ] Review of full diff for regressions
