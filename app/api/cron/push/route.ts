import { timingSafeEqual } from "node:crypto";
import { runPushJob } from "@/features/notifications/server/push";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
export const maxDuration = 10;

const NO_STORE = { "Cache-Control": "no-store" };

function authorized(request: Request): boolean {
  const secret = env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Daily push digest (vercel.json crons). Vercel sends CRON_SECRET as a Bearer token. */
export async function GET(request: Request) {
  if (!authorized(request)) {
    return Response.json(
      { ok: false, error: { code: "UNAUTHENTICATED", message: "Not allowed." } },
      { status: 401, headers: NO_STORE },
    );
  }
  const data = await runPushJob();
  return Response.json({ ok: true, data }, { headers: NO_STORE });
}
