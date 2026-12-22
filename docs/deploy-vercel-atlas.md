# Deploying to Vercel (Hobby) + MongoDB Atlas

## Atlas
- Any Atlas cluster (including free M0) is a replica set, so the transactions used for money writes work.
- **Network Access:** Vercel functions use dynamic IPs, so allow `0.0.0.0/0` (protect the DB with a strong user password and a least-privilege DB user scoped to this database).
- Put the cluster in the region closest to your Vercel function region (e.g. Mumbai `ap-south-1` Atlas ↔ Vercel `bom1`). Set the function region in the Vercel project settings (Hobby allows one region) to cut per-query latency; the app makes several queries per page.
- M0 has a connection cap. `db/client.ts` caches the connection on `globalThis`, which is what keeps serverless instances from exhausting it.

## Environment variables (Vercel → Project → Settings)
- `MONGODB_URI` – Atlas `mongodb+srv://…` string including the database name.
- `AUTH_SECRET` – at least 32 random chars (`openssl rand -base64 32`).
- `TRUSTED_PROXY_HOPS` – leave unset (default 1). Vercel sets `x-vercel-forwarded-for`, which the rate limiter prefers.
- Auth.js detects the Vercel host automatically; set `AUTH_URL` only for a custom domain if sign-in redirects misbehave.

## First deploy checklist
1. Run once from your machine against the production URI to build the new unique indexes (autoIndex is off in production):
   `pnpm db:sync-indexes` (it reads `.env.local`, so temporarily point `MONGODB_URI` there at the Atlas database, run it, then restore it).
   Unique-index builds fail loudly if existing data violates them. Note: `syncIndexes` also drops indexes that are no longer declared in schemas.
2. Deploy. Hit `/auth/login`, sign up, add an expense, and confirm the dashboard updates.
3. Confirm one `Content-Security-Policy` header with a nonce and no console CSP violations.

## Hobby-tier limits to keep in mind
- Serverless function default timeout is short (10s on Hobby by default); keep handlers small. Heavy reports (year-in-review, exports) should stay aggregation-based.
- Rate limiting is stored in Mongo (works across instances without Redis).
- Vercel Speed Insights works only when deployed; the `/_vercel` 404 locally is expected.

## Push notifications (optional)
1. `npx web-push generate-vapid-keys`, then set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (`mailto:…`) in Vercel → Environment Variables.
2. Set `CRON_SECRET` (`openssl rand -hex 32`). Vercel sends it to the cron route automatically.
3. `vercel.json` schedules `/api/cron/push` daily at 02:30 UTC (08:00 IST), within the Hobby limit of one run a day. Users get at most one push per local day, only 07:00–21:59 their time, and only for new items. On Pro you can make it hourly (`0 * * * *`) and every time zone gets a morning push; nothing else changes.
4. Run `pnpm db:sync-indexes` once: it creates the `push_subscriptions` indexes.

Without the VAPID variables the feature hides itself, and the cron route returns 401 without `CRON_SECRET`.
