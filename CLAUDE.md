# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

Package manager is pnpm.

- `pnpm dev` / `pnpm build` / `pnpm start` — Next.js 16 (App Router)
- `pnpm lint` (eslint), `pnpm typecheck` (`tsc --noEmit`)
- `pnpm test` — Vitest (node environment, `**/*.test.ts(x)`); watch with `pnpm test:watch`
- Single test: `pnpm vitest run features/fixed/lib/billing.test.ts` (add `-t "name"` to filter by test name)
- `pnpm db:seed` / `pnpm db:seed:test` — seed MongoDB via `tsx --env-file=.env.local`

Requires `.env.local` with `MONGODB_URI` and `AUTH_SECRET` (≥32 chars); `lib/env.ts` validates them with zod and throws at startup.

## What the app is

Pocketbook is an INR-first, mobile-first personal-finance PWA (Next.js 16, React 19, MongoDB/Mongoose, Auth.js v5, TanStack Query, RHF + Zod, Tailwind v4, Radix, Recharts). Core idea is commitment isolation: **Fixed** (promised money) is tracked separately from **Variable** spending, and the headline metric is Free Cash = Income − Fixed − Variable. `README.md` is a long, detailed screen-by-screen audit of the app; consult it for behavior of a specific surface.

## Architecture

Path alias `@/` maps to the repo root (no `src/`). Layers, top to bottom:

- `app/` — routes only. `app/(app)/*` is the authenticated shell (`AppShell`: tab bar, quick-log FAB, view transitions keyed off `lib/nav/tab-order.ts`); `app/auth/*` is login/signup; `app/api/auth` is Auth.js; `app/api/v1/*` is the external token-authenticated REST API. Auth is enforced by `proxy.ts` (Next 16's replacement for `middleware.ts`, wrapping `auth.config.ts`) plus `requireUser()` in `lib/auth/server.ts` for server code.
- `features/<domain>/` — vertical slices (categories, dashboard, fixed, income, receivables, savings, settings, variable, shared). Each typically has `actions.ts` (server actions), `schema.ts` (zod), `components/`, `hooks/`, and `lib/` (pure logic with colocated `*.test.ts`).
- `db/models/*` (Mongoose schemas) → `db/repositories/*` (the only place that queries Mongo; return plain objects like `PlainFixedExpense`) . `db/client.ts` caches the connection on `globalThis`. Root-level `auth.ts` / `auth.config.ts` are the Auth.js entry points; shared action helpers live in `lib/action-result.ts`, query keys in `lib/query-keys.ts`.
- `lib/` — cross-cutting helpers: `format/` (money, date), `api-tokens/`, `preferences/` (calm mode, density, localStorage-backed hooks), `pwa/`, `theme/`.

### Conventions that span many files

- **Deploy**: Vercel + MongoDB Atlas (replica set required: money writes use transactions). Production has autoIndex off — run `pnpm db:sync-indexes`. See `docs/deploy-vercel-atlas.md`; audit status in `docs/agent/audit-checklist.md`.
- **Server actions never throw**: they return `ActionResult<T>` = `{ok:true,data} | {ok:false,error:{code,message,field?}}`. Each action calls `requireUser()` and scopes every query by `userId`. The REST routes use the same `{ok, error}` envelope.
- **Money is integer paise** (`*Paise` fields everywhere); format only at the edge via `lib/format/money.ts`.
- **Dates are UTC-midnight**; use the helpers in `lib/format/date.ts` and `features/fixed/lib/billing.ts` (`utcStartOfDay`, `cycleBoundsAt`, …) rather than local-time date math.
- **Fixed-expense status is derived, never stored**: paid/overdue/upcoming/skipped/inactive/ended come from the pure billing engine in `features/fixed/lib/billing.ts` (month-end clamping, leap days, skipped cycles). Change that file with its tests (`billing.test.ts`, `frequency.test.ts`).
- **Tests are for pure logic only** (billing, view-models, bucketing, date helpers); there are no component or DB tests.
- **External API single source of truth**: `lib/api-tokens/registry.ts` drives the Settings → API tokens UI, `requireToken` scope enforcement, and the developer-docs view. Add new REST resources there, and keep it isomorphic (no server-only imports). Routes live under `app/api/v1/` and are always dynamic.
- Server-only modules import `"server-only"`.

## Knowledge Graph

**Read `docs/agent/knowledge-graph.md` whenever you:**
- Answer any architecture, cross-module, or "how does X work" question
- Plan to grep, find, or glob through the codebase
- Need to understand an unfamiliar module or trace a call chain
- Are about to refactor or change something with unclear blast radius

It covers graphify (`graphify-out/`) and code-review-graph (MCP tools, impact analysis). After modifying code, run `graphify update .`.
