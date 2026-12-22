import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Unknown addresses and missing records (`notFound()`): say so and offer a way back. */
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 px-6">
      <p className="text-sm text-(--muted)">Page not found</p>
      <h1 className="font-display text-3xl tracking-tight text-(--text)">
        There&rsquo;s nothing at this address.
      </h1>
      <p className="text-sm text-(--muted)">
        The link may be out of date, or the item it pointed to was deleted.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link href="/dashboard">Go to Home</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/variable">Spending</Link>
        </Button>
      </div>
    </main>
  );
}
