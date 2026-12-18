import Link from "next/link";
import { LoginForm } from "./LoginForm";
import { safeReturnTo } from "@/lib/auth/return-to";

type SearchParams = { returnTo?: string; expired?: string };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { returnTo, expired } = await searchParams;
  const safe = safeReturnTo(returnTo);
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-(--text)">
          Welcome back
        </h1>
        <p className="mt-1 text-sm text-(--muted)">
          Sign in to your Pocketbook account.
        </p>
      </div>

      {expired === "1" ? (
        <p
          role="status"
          className="rounded-[var(--radius-input)] border border-(--border) px-3 py-2 text-sm text-(--muted)"
        >
          Your session ended. Please sign in again.
        </p>
      ) : null}

      <LoginForm returnTo={safe} />

      <p className="text-xs text-(--muted)">
        New here?{" "}
        <Link
          href={`/auth/signup?returnTo=${encodeURIComponent(safe)}`}
          className="font-medium text-(--accent-text) underline underline-offset-2 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
